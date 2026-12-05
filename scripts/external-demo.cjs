// Creates one genuinely external issue market and records a creator sanity trade.
// Devnet only. This wallet is explicitly excluded from third-party traction counts.
const fs = require("fs");
const path = require("path");
const bs58Module = require("bs58");
const bs58 = bs58Module.default || bs58Module;
const { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");
const { i80f48ToNumber, priceFromReserves, estimateSwapOutput } = require("@pm-amm/sdk/math");

const RPC = process.env.RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const ISSUE = { owner: "sparkfun-labs", repo: "pm-amm", number: 12 };
const ISSUE_URL = `https://github.com/${ISSUE.owner}/${ISSUE.repo}/issues/${ISSUE.number}`;
const NAME = `deadline:${ISSUE.owner}/${ISSUE.repo}#${ISSUE.number}`;
const ROOT = path.resolve(__dirname, "..");
const STATE_FILE = path.join(ROOT, "artifacts", "external-demo-state.json");
const PROOF_FILE = path.join(ROOT, "artifacts", "external-demo.json");
const state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : {};
const save = () => fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
const now = () => Math.floor(Date.now() / 1000);

function currentState(market) {
  const lEff = i80f48ToNumber(market.lZero) * Math.sqrt(Math.max(market.endTs.toNumber() - now(), 1));
  const x = i80f48ToNumber(market.reserveYes);
  const y = i80f48ToNumber(market.reserveNo);
  return { x, y, lEff, price: priceFromReserves(x, y, lEff) };
}

async function main() {
  if (Buffer.byteLength(NAME) > 64) throw new Error("External market name exceeds the on-chain field");
  const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(
    fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"),
  )));
  const connection = new Connection(RPC, "confirmed");
  const provider = new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  const issueResponse = await fetch(`https://api.github.com/repos/${ISSUE.owner}/${ISSUE.repo}/issues/${ISSUE.number}`);
  if (!issueResponse.ok) throw new Error(`External GitHub issue check failed: ${issueResponse.status}`);
  const issue = await issueResponse.json();
  if (issue.state !== "open") throw new Error("The external issue is no longer open; choose another issue");
  if (issue.user.login.toLowerCase() === "xshadowxiq") throw new Error("External proof must not use the project owner's issue");

  const sol = (await connection.getBalance(wallet.publicKey)) / LAMPORTS_PER_SOL;
  const ata = getAssociatedTokenAddressSync(USDC_MINT, wallet.publicKey);
  const usdc = Number((await connection.getTokenAccountBalance(ata)).value.uiAmount || 0);
  if (!state.marketPda && (sol < 0.08 || usdc < 52)) throw new Error(`Insufficient devnet funds: ${sol} SOL · ${usdc} mUSDC`);

  let marketPda;
  if (state.marketPda) {
    marketPda = new PublicKey(state.marketPda);
  } else {
    const existing = await client.program.account.market.all([
      { dataSize: 443 },
      { memcmp: { offset: 315, bytes: bs58.encode(Buffer.from(`${NAME}\0`)) } },
    ]);
    if (existing.length > 0) {
      marketPda = existing[0].publicKey;
      state.marketId = existing[0].account.marketId.toString();
      state.marketPda = marketPda.toBase58();
      state.createSignature = "pre-existing-on-chain";
      save();
    } else {
      console.log(`Creating seven-day external market: ${ISSUE_URL}`);
      const created = await client.send.createMarket({
        name: NAME, durationSecs: 7 * 86_400, initialPriceBps: 5000, depositUsdc: 50,
      });
      marketPda = new PublicKey(created.marketPda);
      state.marketId = created.marketId.toString();
      state.marketPda = marketPda.toBase58();
      state.createSignature = created.signature;
      save();
      console.log(`Created external market #${state.marketId}: ${created.signature}`);
    }
  }

  if (!state.tradeSignature) {
    const account = await client.fetchMarket(marketPda);
    const current = currentState(account);
    const amountIn = 2_000_000;
    const estimate = estimateSwapOutput(current.x, current.y, current.lEff, amountIn * 0.98, "yes");
    const minOut = Math.floor(estimate.output * 0.99);
    console.log("Buying YES with 2 mUSDC as a creator-only sanity check…");
    state.tradeSignature = await client.send.swap(marketPda, "usdcToYes", amountIn, minOut);
    save();
    console.log(`Creator sanity trade: ${state.tradeSignature}`);
  }

  const account = await client.fetchMarket(marketPda);
  const proof = {
    verifiedAt: new Date().toISOString(), network: "devnet",
    wallet: wallet.publicKey.toBase58(), walletRole: "project-authority-excluded-from-traction",
    externalIssue: ISSUE_URL, externalIssueTitle: issue.title, externalIssueAuthor: issue.user.login,
    marketId: state.marketId || account.marketId.toString(), marketPda: marketPda.toBase58(),
    endTs: account.endTs.toNumber(), createSignature: state.createSignature,
    creatorSanityTradeSignature: state.tradeSignature,
    appUrl: `https://xshadowxiq.github.io/deadline-markets/#/market/${state.marketId || account.marketId.toString()}`,
  };
  fs.writeFileSync(PROOF_FILE, JSON.stringify(proof, null, 2));
  console.log(JSON.stringify(proof, null, 2));
}

main().catch((error) => {
  console.error(`EXTERNAL DEMO FAILED: ${error.message}`);
  process.exit(1);
});
