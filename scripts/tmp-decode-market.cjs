
const { Connection, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");

(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const programId = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
  const usdc = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
  const client = PmAmmClient.readOnly(connection, programId, usdc);
  const market = await client.fetchMarket(new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf"));
  const I80 = BigInt(2) ** BigInt(48);
  const dec = (v) => {
    const bn = BigInt(v.toString());
    const intPart = bn / I80;
    const fracPart = bn % I80;
    return Number(intPart) + Number(fracPart) / Number(I80);
  };
  console.log(JSON.stringify({
    reserveYes: dec(market.reserveYes),
    reserveNo: dec(market.reserveNo),
    lZero: dec(market.lZero),
    endTs: market.endTs.toNumber(),
    lastAccrualTs: market.lastAccrualTs.toNumber(),
  }));
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
