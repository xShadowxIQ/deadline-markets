
const { Connection, PublicKey } = require("@solana/web3.js");
const RPC = "https://api.devnet.solana.com";
const PDA = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
const OURS = new Set([
  "8EJdrvnfQiCpEELtAcLEX19Gdvkj2Db47egQH3SChYtn",
  "9V1fq1uq8HEm12oewk19onZTy8D5W1z7W3fV9hEpAiBD",
]);
(async () => {
  const connection = new Connection(RPC, "confirmed");
  const history = await connection.getSignaturesForAddress(PDA, { limit: 40 });
  const rows = [];
  for (const item of history.slice().reverse()) {
    let tx = null;
    for (let attempt = 0; attempt < 4 && !tx; attempt++) {
      try { tx = await connection.getParsedTransaction(item.signature, { maxSupportedTransactionVersion: 0 }); } catch { await new Promise((r) => setTimeout(r, 900)); }
    }
    if (!tx || tx.meta?.err) continue;
    const payer = tx.transaction.message.accountKeys[0]?.pubkey?.toBase58();
    const isPredict = tx.transaction.message.instructions.some((ix) => ix.programId?.toBase58() === "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
    if (!isPredict) continue;
    rows.push({
      signature: item.signature.slice(0, 24),
      blockTime: item.blockTime ? new Date(item.blockTime * 1000).toISOString() : null,
      payer,
      ours: OURS.has(payer),
    });
    await new Promise((r) => setTimeout(r, 180));
  }
  console.log(JSON.stringify(rows, null, 2));
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
