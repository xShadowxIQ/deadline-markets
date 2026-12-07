
const { Connection } = require("@solana/web3.js");
const SIGNATURE = "5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN";
(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const tx = await connection.getParsedTransaction(SIGNATURE, { maxSupportedTransactionVersion: 0 });
  console.log("found:", Boolean(tx));
  console.log("err:", JSON.stringify(tx?.meta?.err));
  console.log("fee:", tx?.meta?.fee, "lamports");
  console.log("computeUnits:", tx?.meta?.computeUnitsConsumed);
  console.log("blockTime:", tx?.meta?.blockTime ? new Date(tx.meta.blockTime * 1000).toISOString() : null);
  const keys = tx?.transaction?.message?.accountKeys?.map((key) => key.pubkey?.toBase58?.() ?? key.toBase58?.()) ?? [];
  console.log("involves the external market:", keys.includes("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf"));
  const mints = (tx?.meta?.preTokenBalances ?? []).map((b) => b.mint);
  console.log("token mints touched:", [...new Set(mints)].join(", "));
})().catch((error) => { console.error("ERR", error.message); process.exit(1); });
