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
const targets = [
  { marketId: external.marketId, pda: external.marketPda, issue: external.externalIssue },
  { marketId: lifecycle.openDemo.marketId, pda: lifecycle.openDemo.marketPda, issue: lifecycle.openDemo.issue },
];
const excluded = new Set([external.wallet, lifecycle.wallet, ...(process.env.EXCLUDE_WALLETS || "").split(",").filter(Boolean)]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const connection = new Connection(RPC, "confirmed");
  const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"))));
  const client = PmAmmClient.fromProvider(new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" }), PROGRAM_ID, USDC_MINT);
  const swaps = [];
  const scannedSignatures = new Set();

  for (const target of targets) {
    const signatures = [];
    let before;
    while (true) {
      const page = await connection.getSignaturesForAddress(new PublicKey(target.pda), { limit: 1000, before });
      signatures.push(...page);
      if (page.length < 1000) break;
      before = page[page.length - 1].signature;
    }
    for (const item of signatures) {
      if (item.err || scannedSignatures.has(item.signature)) continue;
      scannedSignatures.add(item.signature);
      let tx;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          tx = await connection.getParsedTransaction(item.signature, { maxSupportedTransactionVersion: 0 });
          break;
        } catch (error) {
          if (attempt === 3) throw error;
          await sleep(500 * (2 ** attempt));
        }
      }
      if (!tx || tx.meta?.err) continue;
      const feePayer = tx.transaction.message.accountKeys[0]?.pubkey?.toBase58();
      if (!feePayer) continue;
      for (const ix of tx.transaction.message.instructions) {
        if (!ix.programId?.equals(PROGRAM_ID) || !ix.data) continue;
        let decoded;
        try { decoded = client.program.coder.instruction.decode(ix.data, "base58"); } catch { continue; }
        if (decoded?.name !== "swap") continue;
        swaps.push({
          marketId: target.marketId,
          issue: target.issue,
          signature: item.signature,
          wallet: feePayer,
          projectWallet: excluded.has(feePayer),
          direction: Object.keys(decoded.data.direction || {})[0] || "unknown",
          blockTime: tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null,
          explorer: `https://solscan.io/tx/${item.signature}?cluster=devnet`,
        });
      }
    }
  }

  const thirdParty = swaps.filter((swap) => !swap.projectWallet);
  const report = {
    generatedAt: new Date().toISOString(), network: "devnet",
    methodology: "Successful PREDICT swap instructions by fee-paying wallet; project wallets and failed transactions excluded.",
    excludedWallets: [...excluded],
    thirdPartySwapCount: thirdParty.length,
    uniqueThirdPartyWallets: new Set(thirdParty.map((swap) => swap.wallet)).size,
    projectWalletSwapCount: swaps.filter((swap) => swap.projectWallet).length,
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
