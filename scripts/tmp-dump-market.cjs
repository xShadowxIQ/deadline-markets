
const { Connection, PublicKey } = require("@solana/web3.js");
const MARKET = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
const SIG = "5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN";
const I80 = 2 ** 48;

function decodeI80(buf, offset) {
  const raw = buf.readBigInt64LE(offset);
  const intPart = raw / BigInt(I80);
  const fracPart = raw % BigInt(I80);
  return Number(intPart) + Number(fracPart) / I80;
}

(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const tx = await connection.getParsedTransaction(SIG, { maxSupportedTransactionVersion: 0 });
  const slot = tx.slot;
  const marketBefore = await connection.getAccountInfo(MARKET, { commitment: "confirmed", minContextSlot: slot });
  const data = marketBefore.data;
  // Anchor market account layout: need reserve_yes, reserve_no, l_zero, end_ts, last_accrual_ts.
  const keys = ["reserveYes", "reserveNo", "lZero", "endTs", "lastAccrualTs"];
  const borsh = require("@project-serum/anchor");
  const coder = new borsh.BorshInstructionCoder("");
  console.log("market bytes:", data.length);
  // Dump as raw u64/i80 pairs around the known field order to locate them.
  const view = new DataView(data.buffer, data.byteOffset, data.length);
  const dump = [];
  for (let off = 0; off + 16 <= data.length; off += 8) {
    dump.push({ off, le: view.getBigUint64(off, true).toString() });
  }
  console.log(JSON.stringify(dump.slice(0, 24)));
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
