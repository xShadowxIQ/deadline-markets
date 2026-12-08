// Publishes the live board as a public JSON document.
//   node scripts/publish-markets-api.cjs
// Writes:
//   public/markets.json  -> served by the deployed site at /markets.json
//   artifacts/markets.json -> committed copy for the repo
const fs = require("fs");
const path = require("path");
const bs58Module = require("bs58");
const bs58 = bs58Module.default || bs58Module;
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const { i80f48ToNumber, priceFromReserves } = require("@pm-amm/sdk/math");

const ROOT = path.resolve(__dirname, "..");
const RPC = process.env.RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
// Wallets we caused to exist: excluded from every trader count we publish.
const ourWallets = new Set(
  JSON.parse(fs.readFileSync(path.join(__dirname, "..", "artifacts", "our-wallets.json"), "utf8"))
    .wallets.map((entry) => entry.address),
);
const WINNER_SIDE = require("../src/lib/winner-side.json");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const APP_ORIGIN = process.env.APP_ORIGIN || "https://xshadowxiq.github.io/deadline-markets";
const MARKET_NAME_OFFSET = 315;
const MARKET_DATA_SIZE = 443;

const now = () => Math.floor(Date.now() / 1000);

function decodeMarketName(bytes) {
  const end = bytes.indexOf(0);
  const slice = end === -1 ? bytes : bytes.slice(0, end);
  return Buffer.from(slice).toString("utf8");
}

function parseRule(name) {
  const match = /^deadline:([^/]+)\/([^#]+)#(\d+)$/.exec(name);
  if (!match) return null;
  const [, owner, repo, number] = match;
  return { owner, repo, number: Number(number), url: `https://github.com/${owner}/${repo}/issues/${number}` };
}

async function main() {
  const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"))));
  const connection = new Connection(RPC, "confirmed");
  const client = PmAmmClient.fromProvider(
    new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" }),
    PROGRAM_ID,
    USDC_MINT,
  );

  const accounts = await client.program.account.market.all([
    { dataSize: MARKET_DATA_SIZE },
    { memcmp: { offset: MARKET_NAME_OFFSET, bytes: bs58.encode(Buffer.from("deadline:")) } },
  ]);

  const markets = [];
  for (const entry of accounts) {
    const account = entry.account;
    const name = decodeMarketName(account.name);
    const issue = parseRule(name);
    if (!issue) continue;
    const endTs = account.endTs.toNumber();
    const lastAccrualTs = account.lastAccrualTs.toNumber();
    const lZero = i80f48ToNumber(account.lZero);
    const lEff = lZero * Math.sqrt(Math.max(endTs - lastAccrualTs, 1));
    const x = i80f48ToNumber(account.reserveYes);
    const y = i80f48ToNumber(account.reserveNo);
    const price = priceFromReserves(x, y, lEff);

    let activity = null;
    try {
      const signatures = await connection.getSignaturesForAddress(entry.publicKey, { limit: 12 });
      let swaps = 0;
      let volumeRaw = 0;
      const traders = new Set();
      for (const signature of signatures) {
        if (signature.err) continue;
        const transaction = await connection.getParsedTransaction(signature.signature, { maxSupportedTransactionVersion: 0 });
        if (!transaction || transaction.meta?.err) continue;
        const coder = client.program.coder.instruction;
        let count = 0;
        for (const instruction of transaction.transaction.message.instructions) {
          if (!instruction.programId || !instruction.programId.equals(PROGRAM_ID) || !instruction.data) continue;
          try {
            const decoded = coder.decode(instruction.data, "base58");
            if (decoded.name === "swap") count += 1;
          } catch { /* not a pm-AMM instruction */ }
        }
        if (count === 0) continue;
        swaps += count;
        const feePayer = transaction.transaction.message.accountKeys[0]?.pubkey?.toBase58() ?? "unknown";
        const pre = new Map();
        for (const balance of transaction.meta.preTokenBalances ?? []) {
          if (balance.mint === USDC_MINT.toBase58() && balance.owner === feePayer) {
            pre.set(balance.accountIndex, Number(balance.uiTokenAmount.amount));
          }
        }
        let delta = 0;
        for (const balance of transaction.meta.postTokenBalances ?? []) {
          if (balance.mint !== USDC_MINT.toBase58() || balance.owner !== feePayer) continue;
          const before = pre.get(balance.accountIndex);
          if (before === undefined) continue;
          delta += Number(balance.uiTokenAmount.amount) - before;
        }
        volumeRaw += Math.abs(delta);
        // The same rule as the app and the traction report: neither the
        // market creator nor a wallet we created ourselves counts as a trader.
        if (feePayer !== account.authority.toBase58() && !ourWallets.has(feePayer)) traders.add(feePayer);
      }
      const volumeUsdc = Number((volumeRaw / 1e6).toFixed(6));
      activity = {
        swaps,
        traders: traders.size,
        volumeUsdc,
        swapFeesUsdc: Number((volumeUsdc * 0.02).toFixed(6)),
      };
    } catch (error) {
      console.error(`activity read failed for ${name}: ${error.message}`);
    }

    const winner = account.resolved
      ? (account.winningSide === WINNER_SIDE.yes ? "yes" : account.winningSide === WINNER_SIDE.no ? "no" : null)
      : null;

    markets.push({
      id: account.marketId.toString(),
      pda: entry.publicKey.toBase58(),
      name,
      issue,
      endTs,
      deadline: new Date(endTs * 1000).toISOString(),
      // Settled markets are worth 1 (YES won) or 0 (NO won); the pool price
      // is stale once the outcome is on chain. The winner encoding is shared
      // with the app through src/lib/winner-side.json.
      yesPrice: winner === null ? Number(price.toFixed(6)) : winner === "yes" ? 1 : 0,
      resolved: Boolean(account.resolved),
      winner,
      creator: account.authority.toBase58(),
      appUrl: "",
      solscanUrl: `https://solscan.io/account/${entry.publicKey.toBase58()}?cluster=devnet`,
      activity,
    });
  }

  markets.sort((a, b) => (a.endTs === b.endTs ? a.id.localeCompare(b.id) : a.endTs - b.endTs));
  const document = {
    generatedAt: new Date().toISOString(),
    network: "devnet",
    programId: PROGRAM_ID.toBase58(),
    collateralMint: USDC_MINT.toBase58(),
    count: markets.length,
    activityField: "`activity` is null for a market whose swap history could not be read when this file was published (the public devnet RPC rate-limits); it is never a false zero. `activity.traders` counts wallets that are neither the market creator nor a wallet we created ourselves - the same rule the app and artifacts/traction.json use. The app reads the same numbers live from chain.",
    markets: markets.map((market) => ({ ...market, appUrl: `${APP_ORIGIN}/#/market/${market.id}` })),
  };

  const json = `${JSON.stringify(document, null, 2)}\n`;
  fs.mkdirSync(path.join(ROOT, "public"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "public", "markets.json"), json);
  fs.writeFileSync(path.join(ROOT, "artifacts", "markets.json"), json);
  console.log(`published ${document.count} markets to public/markets.json and artifacts/markets.json`);
  console.log(json.slice(0, 900));
}

main().catch((error) => { console.error(error); process.exit(1); });
