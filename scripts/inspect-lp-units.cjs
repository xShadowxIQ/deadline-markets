const fs = require("fs");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const { i80f48ToNumber, poolValue, priceFromReserves } = require("@pm-amm/sdk/math");

(async () => {
  const external = JSON.parse(fs.readFileSync("artifacts/external-demo.json", "utf8"));
  const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync("scripts/.devnet-wallet.json", "utf8"))));
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.fromProvider(
    new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" }),
    new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
    new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"),
  );
  const market = await client.fetchMarket(new PublicKey(external.marketPda));
  const now = Math.floor(Date.now() / 1000);
  const endTs = market.endTs.toNumber();
  const lastAccrualTs = market.lastAccrualTs.toNumber();
  const lZero = i80f48ToNumber(market.lZero);
  const lEffNow = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const lEffAtAccrual = lZero * Math.sqrt(Math.max(endTs - lastAccrualTs, 1));
  const x = i80f48ToNumber(market.reserveYes);
  const y = i80f48ToNumber(market.reserveNo);
  const price = priceFromReserves(x, y, lEffAtAccrual);
  const lp = await client.fetchLpPosition(new PublicKey(external.marketPda), wallet.publicKey).catch(() => null);
  console.log(JSON.stringify({
    marketId: market.marketId.toString(),
    now, endTs, lastAccrualTs, secondsSinceAccrual: now - lastAccrualTs,
    lZero, lEffNow, lEffAtAccrual,
    reserveYesFloat: x, reserveNoFloat: y, price,
    poolValueHuman: poolValue(price, lEffNow),
    totalLpSharesFloat: i80f48ToNumber(market.totalLpShares),
    totalLpSharesRaw: market.totalLpShares.toString(),
    unclaimedExcessYes: market.unclaimedExcessYes?.toString(),
    unclaimedExcessNo: market.unclaimedExcessNo?.toString(),
    myLpPosition: lp ? {
      sharesFloat: i80f48ToNumber(lp.shares),
      sharesRaw: lp.shares.toString(),
      collateralDepositedRaw: lp.collateralDeposited.toString(),
      collateralDepositedHuman: Number(lp.collateralDeposited.toString()) / 1e6,
      excessYesRaw: lp.excessYes?.toString(),
      excessNoRaw: lp.excessNo?.toString(),
    } : null,
  }, null, 2));
})().catch((error) => { console.error(error); process.exit(1); });
