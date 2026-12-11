// Auditable third-party traction: successful PREDICT swap instructions only.
// Project authority wallets and failed transactions are excluded.
const fs = require("fs");
const path = require("path");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT_FILE = process.env.TRACTION_REPORT_FILE || path.join(ROOT, "artifacts/traction.json");
const RPC = process.env.RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const external = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/external-demo.json"), "utf8"));
const lifecycle = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/devnet-e2e.json"), "utf8"));
const MARKET_NAME_OFFSET = 315;
const MARKET_DATA_SIZE = 443;

/** Every market whose on-chain name carries our `deadline:` rule, discovered from chain. */
async function discoverTargets(client) {
  const bs58Module = require("bs58");
  const bs58 = bs58Module.default || bs58Module;
  const accounts = await withRpcRetry(() => client.program.account.market.all([
    { dataSize: MARKET_DATA_SIZE },
    { memcmp: { offset: MARKET_NAME_OFFSET, bytes: bs58.encode(Buffer.from("deadline:")) } },
  ]));
  const targets = [];
  for (const entry of accounts) {
    const bytes = entry.account.name;
    const end = bytes.indexOf(0);
    const name = Buffer.from(end === -1 ? bytes : bytes.slice(0, end)).toString("utf8");
    const match = /^deadline:([^/]+)\/([^#]+)#(\d+)$/.exec(name);
    if (!match) continue;
    const [, owner, repo, number] = match;
    targets.push({
      marketId: entry.account.marketId.toString(),
      pda: entry.publicKey.toBase58(),
      issue: `https://github.com/${owner}/${repo}/issues/${number}`,
      creator: entry.account.authority.toBase58(),
    });
  }
  return targets;
}
// Wallets we caused to exist are ours: exclude them, even when they are not
// the project wallet. The list is committed so the exclusion is auditable.
const ourWalletsFile = path.join(ROOT, "artifacts", "our-wallets.json");
const ourWallets = fs.existsSync(ourWalletsFile)
  ? JSON.parse(fs.readFileSync(ourWalletsFile, "utf8")).wallets.map((entry) => entry.address)
  : [];
const excluded = new Set([
  external.wallet,
  lifecycle.wallet,
  ...ourWallets,
  ...(process.env.EXCLUDE_WALLETS || "").split(",").filter(Boolean),
]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retry an RPC call while the public devnet endpoint rate-limits us. */
async function withRpcRetry(operation, attempts = 6, baseDelay = 800) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const message = String(error?.message ?? error);
      const retryable = message.includes("429") || message.includes("rate limit") || message.includes("Too many requests");
      if (!retryable || attempt === attempts - 1) throw error;
      await sleep(baseDelay * (2 ** attempt));
    }
  }
  throw lastError;
}

function usdcLegRawDelta(tx, owner) {
  const mint = USDC_MINT.toBase58();
  const pre = new Map();
  for (const balance of tx.meta?.preTokenBalances ?? []) {
    if (balance.mint === mint && balance.owner === owner) pre.set(balance.accountIndex, Number(balance.uiTokenAmount.amount));
  }
  let delta = 0;
  for (const balance of tx.meta?.postTokenBalances ?? []) {
    if (balance.mint !== mint || balance.owner !== owner) continue;
    const before = pre.get(balance.accountIndex);
    if (before === undefined) continue;
    delta += Number(balance.uiTokenAmount.amount) - before;
  }
  return delta;
}

async function main() {
  const connection = new Connection(RPC, "confirmed");
  const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"))));
  const client = PmAmmClient.fromProvider(new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" }), PROGRAM_ID, USDC_MINT);
  const swaps = [];
  const scannedSignatures = new Set();

  const targets = await discoverTargets(client);
  console.log(`scanning ${targets.length} Deadline markets from chain`);

  for (const target of targets) {
    const signatures = [];
    let before;
    while (true) {
      const page = await withRpcRetry(() => connection.getSignaturesForAddress(new PublicKey(target.pda), { limit: 1000, before }));
      signatures.push(...page);
      if (page.length < 1000) break;
      before = page[page.length - 1].signature;
    }
    for (const item of signatures) {
      if (item.err || scannedSignatures.has(item.signature)) continue;
      scannedSignatures.add(item.signature);
      const tx = await withRpcRetry(() => connection.getParsedTransaction(item.signature, { maxSupportedTransactionVersion: 0 }));
      if (!tx || tx.meta?.err) continue;
      // Pace the public RPC: a burst of transaction reads is what triggers 429s.
      await sleep(150);
      const feePayer = tx.transaction.message.accountKeys[0]?.pubkey?.toBase58();
      if (!feePayer) continue;
      const txSwaps = [];
      for (const ix of tx.transaction.message.instructions) {
        if (!ix.programId?.equals(PROGRAM_ID) || !ix.data) continue;
        let decoded;
        try { decoded = client.program.coder.instruction.decode(ix.data, "base58"); } catch { continue; }
        if (decoded?.name !== "swap") continue;
        txSwaps.push({
          marketId: target.marketId,
          issue: target.issue,
          signature: item.signature,
          wallet: feePayer,
          projectWallet: excluded.has(feePayer) || feePayer === target.creator,
          direction: Object.keys(decoded.data.direction || {})[0] || "unknown",
          blockTime: tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null,
          explorer: `https://solscan.io/tx/${item.signature}?cluster=devnet`,
        });
      }
      if (txSwaps.length > 0) {
        // PREDICT charges 2% on the USDC leg, split 50/50 protocol/creator.
        const rawDelta = Math.abs(usdcLegRawDelta(tx, feePayer));
        const perSwapRaw = rawDelta / txSwaps.length;
        for (const swap of txSwaps) {
          swap.usdcLegAmount = Number((perSwapRaw / 1_000_000).toFixed(6));
          swap.swapFeeUsdc = Number((perSwapRaw * 0.02 / 1_000_000).toFixed(6));
          swap.protocolFeeUsdc = Number((perSwapRaw * 0.01 / 1_000_000).toFixed(6));
          swap.creatorFeeUsdc = Number((perSwapRaw * 0.01 / 1_000_000).toFixed(6));
          swaps.push(swap);
        }
      }
    }
  }

  // A swap that moved no USDC (a YES<->NO conversion) is not traction.
  const thirdParty = swaps.filter((swap) => !swap.projectWallet && swap.usdcLegAmount > 0);
  const project = swaps.filter((swap) => swap.projectWallet && swap.usdcLegAmount > 0);
  const sum = (rows, key) => Number(rows.reduce((total, row) => total + (row[key] || 0), 0).toFixed(6));
  // The docs quote the traction figures with a date ("as of <date>"). That date
  // has to mean something stable: the day the numbers last CHANGED. The file is
  // regenerated every 30 minutes, so generatedAt alone would make the docs
  // look stale every day even when nothing on-chain has moved. So the report
  // carries both: generatedAt is when the file was written, measuredSince is
  // when these figures were established.
  const figures = {
    thirdPartySwapCount: thirdParty.length,
    uniqueThirdPartyWallets: new Set(thirdParty.map((swap) => swap.wallet)).size,
    projectWalletSwapCount: project.length,
    thirdPartyVolumeUsdc: sum(thirdParty, "usdcLegAmount"),
    thirdPartySwapFeesUsdc: sum(thirdParty, "swapFeeUsdc"),
    projectVolumeUsdc: sum(project, "usdcLegAmount"),
    projectSwapFeesUsdc: sum(project, "swapFeeUsdc"),
  };
  let measuredSince = new Date().toISOString();
  try {
    const previous = JSON.parse(fs.readFileSync(OUTPUT_FILE, "utf8"));
    // Compare by value, not by key order: the order of the keys is an
    // implementation detail and must not decide whether the date advances.
    const canonical = (value) =>
      JSON.stringify(Object.fromEntries(Object.entries(value ?? {}).sort(([a], [b]) => a.localeCompare(b))));
    const same = canonical(previous.figures) === canonical(figures);
    // Keep the earlier date while the figures are unchanged.
    if (same && previous.measuredSince) measuredSince = previous.measuredSince;
  } catch {
    // No previous reading: this run establishes the figures.
  }

  const report = {
    generatedAt: new Date().toISOString(), measuredSince, network: "devnet",
    methodology: "Successful PREDICT swap instructions by fee-paying wallet with a non-zero USDC leg; project wallets, wallets we created ourselves (artifacts/our-wallets.json) and failed transactions excluded. USDC-leg volume comes from the signer's USDC token-balance delta, so a market creator's own fee rebate makes the figure a conservative lower bound; the fee shown is 2% of that volume (PREDICT charges 2% on the USDC leg, split 50/50 protocol and creator; for a creator trade the fee rebate makes our volume - and therefore this figure - a lower bound).",
    excludedWallets: [...excluded],
    figures,
    thirdPartySwapCount: figures.thirdPartySwapCount,
    uniqueThirdPartyWallets: figures.uniqueThirdPartyWallets,
    projectWalletSwapCount: figures.projectWalletSwapCount,
    pmAmmMetrics: {
      thirdPartyVolumeUsdc: sum(thirdParty, "usdcLegAmount"),
      thirdPartySwapFeesUsdc: sum(thirdParty, "swapFeeUsdc"),
      thirdPartyProtocolFeesUsdc: sum(thirdParty, "protocolFeeUsdc"),
      thirdPartyCreatorFeesUsdc: sum(thirdParty, "creatorFeeUsdc"),
      projectVolumeUsdc: sum(project, "usdcLegAmount"),
      projectSwapFeesUsdc: sum(project, "swapFeeUsdc"),
    },
    marketsScanned: targets,
    thirdPartySwaps: thirdParty,
  };
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(`TRACTION REPORT FAILED: ${error.message}`);
  process.exit(1);
});
