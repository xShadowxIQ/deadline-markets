
const { Connection, PublicKey } = require("@solana/web3.js");
const RPC = "https://api.devnet.solana.com";
const WALLET = "9V1fq1uq8HEm12oewk19onZTy8D5W1z7W3fV9hEpAiBD";
const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
(async () => {
  const connection = new Connection(RPC, "confirmed");
  const owner = new PublicKey(WALLET);
  const history = await connection.getSignaturesForAddress(owner, { limit: 50 });
  const rows = [];
  for (const item of history.slice().reverse()) {
    let tx = null;
    for (let attempt = 0; attempt < 4 && !tx; attempt++) {
      try { tx = await connection.getParsedTransaction(item.signature, { maxSupportedTransactionVersion: 0 }); } catch { await new Promise((r) => setTimeout(r, 800)); }
    }
    if (!tx) { rows.push({ signature: item.signature, error: "unreadable" }); continue; }
    const programs = tx.transaction.message.instructions.map((ix) => ix.programId?.toBase58()).filter(Boolean);
    const logs = (tx.meta?.logMessages || []).join(" ");
    rows.push({
      signature: item.signature,
      blockTime: item.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null,
      failed: Boolean(tx.meta?.err),
      programs,
      mentionsFaucet: /faucet|airdrop/i.test(logs),
      mentionsPredict: programs.includes(PROGRAM.toBase58()),
      firstLog: (tx.meta?.logMessages || [])[0]?.slice(0, 140) || null,
    });
  }
  console.log(JSON.stringify(rows, null, 2));
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
