/**
 * Why the pm-AMM, with our own numbers.
 *
 * For each live Deadline market this compares what a buyer of YES actually
 * gets under two curves with the SAME starting price and the SAME pool value:
 *
 *   - the pm-AMM (PREDICT's curve: x = L(uΦ(u)+φ(u)−u), y = L(uΦ(u)+φ(u))),
 *     quoted with the SDK's own estimateSwapOutput;
 *   - a constant-product AMM (x·y = k) holding the same capital, charging the
 *     same 2% fee.
 *
 * The comparison is reported whatever it shows: if the pm-AMM is worse for a
 * size, we print that too.
 */
const fs = require("fs");
const path = require("path");
const { Connection, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const { estimateSwapOutput, priceFromReserves } = require("@pm-amm/sdk/math");
const bs58Module = require("bs58");
const bs58 = bs58Module.default || bs58Module;

const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const FEE_BPS = 200;
const SIZES = [5, 25, 100, 500]; // mUSDC

const nowSecs = () => Math.floor(Date.now() / 1000);

/** Rescale the stored reserves to `now` the way the program does. */
function liveState(account, now = nowSecs()) {
  const i80f48ToNumber = (value) => {
    const raw = value.toString();
    if (raw.includes(".")) return Number(raw);
    // Anchor BN values here are i80f48 fixed point.
    return Number(raw) / 2 ** 48;
  };
  const endTs = account.endTs.toNumber();
  const secondsLeft = Math.max(endTs - now, 0);
  const lZero = i80f48ToNumber(account.lZero);
  const lEff = lZero * Math.sqrt(Math.max(secondsLeft, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - account.lastAccrualTs.toNumber(), 1));
  const scale = lLast > 0 ? lEff / lLast : 0;
  const x = i80f48ToNumber(account.reserveYes) * scale;
  const y = i80f48ToNumber(account.reserveNo) * scale;
  const price = priceFromReserves(x, y, lEff);
  return { x, y, lEff, price, secondsLeft };
}

/** Constant-product quote: same starting price, same pool value, same fee. */
function constantProductQuote(state, amountInRaw) {
  const { lEff, price } = state;
  const collateral = lEff / 2;                       // half the capital on the YES side
  const yesTokens = lEff / (2 * price);              // -> price = collateral / yesTokens
  const fee = Math.floor((amountInRaw * FEE_BPS) / 10_000);
  const net = amountInRaw - fee;
  const out = (net * collateral) / (collateral + net);
  const priceAfter = (collateral - net) / (yesTokens - out);
  return { out, fee, priceAfter, priceImpact: (priceAfter - price) / price };
}

(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.readOnly(
    connection,
    new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
    new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"),
  );
  const accounts = await client.program.account.market.all([
    { dataSize: 443 },
    { memcmp: { offset: 315, bytes: bs58.encode(Buffer.from("deadline:")) } },
  ]);

  const markets = [];
  for (const { publicKey, account } of accounts) {
    const name = Buffer.from(account.name).toString("utf8").replace(/\0/g, "");
    if (!name.startsWith("deadline:")) continue;
    if (account.resolved) continue;
    const state = liveState(account);
    if (state.lEff <= 0) continue;
    const rows = SIZES.map((sizeM) => {
      const amountIn = sizeM * 1e6;
      const pmamm = estimateSwapOutput(state.x, state.y, state.lEff, amountIn, "yes");
      const cp = constantProductQuote(state, amountIn);
      return {
        sizeUsdc: sizeM,
        pmamm: {
          outputTokens: pmamm.output,
          avgPrice: pmamm.output / amountIn,
          priceImpactPct: pmamm.priceImpact * 100,
        },
        constantProduct: {
          outputTokens: cp.out,
          avgPrice: cp.out / amountIn,
          priceImpactPct: cp.priceImpact * 100,
        },
        pmammAdvantageTokens: cp.out - pmamm.output,
      };
    });
    markets.push({
      marketId: account.marketId.toString(),
      name,
      pda: publicKey.toBase58(),
      price: state.price,
      poolValueUsdc: state.lEff / 1e6,
      secondsLeft: state.secondsLeft,
      rows,
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    method: "Same starting price, same pool value, same 2% fee. pm-AMM quoted with @pm-amm/sdk estimateSwapOutput; constant-product solved directly (x*y=k).",
    markets,
  };
  fs.writeFileSync(path.join(ARTIFACTS, "curve-comparison.json"), JSON.stringify(report, null, 2));
  for (const market of markets) {
    console.log(`\n${market.name} — price ${(market.price * 100).toFixed(1)}%, pool ${market.poolValueUsdc.toFixed(2)} mUSDC`);
    for (const row of market.rows) {
      console.log(
        `  ${String(row.sizeUsdc).padStart(4)} mUSDC: pm-AMM ${row.pmamm.outputTokens.toFixed(0)} tokens (${row.pmamm.priceImpactPct.toFixed(2)}% impact) | CP ${row.constantProduct.outputTokens.toFixed(0)} tokens (${row.constantProduct.priceImpactPct.toFixed(2)}% impact) | pm-AMM gives ${row.pmammAdvantageTokens.toFixed(0)} more`,
      );
    }
  }
})().catch((error) => { console.error("ERR", error.message); process.exit(1); });
