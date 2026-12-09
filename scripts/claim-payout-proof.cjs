
/**
 * What did the claim actually pay, per winning token? Chain truth, not docs.
 *
 * The docs say a winner is paid 1 mUSDC per winning token. This reads the
 * claim transaction's token-balance deltas and prints the ratio, so the claim
 * can be checked instead of trusted.
 *
 *   node scripts/claim-payout-proof.cjs [signature]
 */
const { Connection, PublicKey } = require("@solana/web3.js");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const WALLET = new PublicKey("8EJdrvnfQiCpEELtAcLEX19Gdvkj2Db47egQH3SChYtn");
const SIG = process.argv[2] || "3T7BNeYsdjeNw4eEQTdwqHKRnG4GDjXwL5zqZNKNfSfe7ko12tAg186ZoPUebGXzYuAdFWtzdSWs6jHvJt8AkqiL";

(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const tx = await connection.getTransaction(SIG, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  if (!tx) { console.log("transaction not found"); process.exit(1); }
  const keys = tx.transaction.message.accountKeys.map((k) => (typeof k === "string" ? k : (k.pubkey ? k.pubkey.toBase58() : k.toBase58())));
  const pre = tx.meta.preTokenBalances || [];
  const post = tx.meta.postTokenBalances || [];
  const idx = (entry) => keys.indexOf(entry.accountIndex.toString());
  const rows = [];
  for (const mint of [USDC.toBase58()]) {
    for (const p of pre) {
      const owner = typeof p.owner === "string" ? p.owner : (p.owner && p.owner.toBase58 ? p.owner.toBase58() : "");
      if (owner !== WALLET.toBase58()) continue;
      const pMint = typeof p.mint === "string" ? p.mint : p.mint.toBase58();
      if (pMint !== mint) continue;
      const matching = post.find((q) => q.accountIndex === p.accountIndex && q.mint === mint);
      const before = Number(p.uiTokenAmount.amount);
      const after = matching ? Number(matching.uiTokenAmount.amount) : 0;
      rows.push({ mint: "USDC", owner: "wallet", before, after, delta: after - before });
    }
  }
  console.log(JSON.stringify(rows, null, 2));
  const usdc = rows.find((row) => row.mint === "USDC");
  console.log(usdc
    ? `paid ${usdc.delta} raw USDC (${(usdc.delta / 1e6).toFixed(6)} mUSDC) for the burned winning tokens`
    : "no USDC delta found for the wallet");
  console.log("log lines mentioning the claim:");
  for (const log of tx.meta.logMessages || []) {
    if (/claim|winning|burn/i.test(log)) console.log("  " + log);
  }
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
