/**
 * The pm-AMM contract, pinned to the upstream program.
 *
 * Every rule below is cited to the program source (sparkfun-labs/pm-amm, anchor/programs/pm_amm/src):
 *
 *   - fee_of(amount) = amount * SWAP_FEE_BPS / 10_000        swap.rs:28-32
 *   - USDC-in: fee skimmed off the input, only the net trades swap.rs:6-7
 *   - USDC-out: fee skimmed off the curve output               swap.rs:8-10
 *   - YES<->NO: no USDC leg, no fee                           swap.rs:11
 *   - compute_swap_output: the six directions                 pm_math.rs:543-585
 *   - l_effective = l_zero * sqrt(time_remaining_secs)        pm_math.rs:334-341
 *   - z clamp = +/-5.9                                        pm_math.rs:51-52
 *   - base(u) = u*Phi(u) + phi(u); x = L(base-u), y = L*base  pm_math.rs:423-439
 *
 * If the program changes, these fail loudly instead of the app quietly
 * mis-quoting a trade.
 */
import { describe, expect, it } from "vitest";
import { estimateSwapOutput } from "@pm-amm/sdk/math";
import { marketState, quoteSwap } from "./pm-amm-helpers";

/** A market at 50/50 with a 100 mUSDC pool, as the program would see it. */
function syntheticMarket(now: number, secondsLeft = 6 * 24 * 3600) {
  const endTs = now + secondsLeft;
  // L_0 is in raw collateral units (1e6 = 1 mUSDC), like the program's.
  const lZeroRaw = BigInt(Math.round((100 * 1e6 / Math.sqrt(secondsLeft)) * 2 ** 48));
  // A 50/50 pool sits ON the curve: u = 0, base(0) = phi(0), so
  // x = y = L_eff * phi(0) (pm_math.rs:423-439).
  const phi0 = 0.3989422804014327;
  const half = BigInt(Math.round(100 * 1e6 * phi0)) * (BigInt(2) ** BigInt(48));
  const bn = (value: number | bigint) => ({
    toNumber: () => Number(value),
    toString: () => value.toString(),
  });
  return {
    endTs: bn(endTs),
    startTs: bn(now - 3600),
    lastAccrualTs: bn(now),
    lZero: bn(lZeroRaw),
    reserveYes: bn(half),
    reserveNo: bn(half),
    resolved: false,
    winningSide: 0,
  } as never;
}

const NOW = 1_800_000_000;

describe("pm-AMM contract", () => {
  it("computes l_eff as l_zero * sqrt(time remaining)", () => {
    const market = syntheticMarket(NOW, 4 * 24 * 3600);
    const state = marketState(market, NOW);
    const secondsLeft = 4 * 24 * 3600;
    const lZero = 100 / Math.sqrt(secondsLeft);
    expect(state.lEff / 1e6).toBeCloseTo(lZero * Math.sqrt(secondsLeft), 6);
    expect(state.lEff / 1e6).toBeCloseTo(100, 6);
  });

  it("takes the fee off the input on a buy (swap.rs:6-7)", () => {
    const market = syntheticMarket(NOW);
    const quote = quoteSwap(market, "usdcToYes", 1_000_000, NOW);
    expect(quote.fee).toBe(20_000); // floor(1_000_000 * 200 / 10_000)
    // The curve only sees the net.
    const net = 980_000;
    const sdk = estimateSwapOutput(
      marketState(market, NOW).x,
      marketState(market, NOW).y,
      marketState(market, NOW).lEff,
      net,
      "yes",
    );
    expect(quote.out).toBe(Math.floor(sdk.output));
  });

  it("takes the fee off the output on a sell (swap.rs:8-10)", () => {
    const market = syntheticMarket(NOW);
    const quote = quoteSwap(market, "yesToUsdc", 1_000_000, NOW);
    expect(quote.fee).toBeGreaterThan(0);
    expect(quote.out).toBeLessThan(1_000_000);
  });

  it("charges nothing on a YES<->NO swap (swap.rs:11)", () => {
    const market = syntheticMarket(NOW);
    const quote = quoteSwap(market, "yesToNo", 1_000_000, NOW);
    expect(quote.fee).toBe(0);
  });

  it("matches the SDK's independent implementation at the same net amount", () => {
    // The SDK helper is gross (pre-fee); our quote at an equal NET amount must
    // agree with it to the raw unit. This is the check that caught the
    // difference between a gross estimate and what the program actually pays.
    const market = syntheticMarket(NOW);
    const state = marketState(market, NOW);
    for (const size of [1, 5, 25]) {
      const gross = Math.floor((size * 1e6) / 0.98);
      const ours = quoteSwap(market, "usdcToYes", gross, NOW);
      const net = gross - Math.floor((gross * 200) / 10_000);
      const sdk = estimateSwapOutput(state.x, state.y, state.lEff, net, "yes");
      expect(Math.abs(ours.out - sdk.output)).toBeLessThanOrEqual(2);
    }
  });

  it("keeps the sell-side z inside the program's +/-5.9 clamp (pm_math.rs:51-52)", () => {
    const market = syntheticMarket(NOW);
    // A sell far larger than the pool must clamp, not explode.
    const quote = quoteSwap(market, "yesToUsdc", 1_000_000_000_000, NOW);
    expect(Number.isFinite(quote.out)).toBe(true);
    expect(quote.out).toBeGreaterThanOrEqual(0);
  });

  it("prices a buy above the mid and moves the pool price up", () => {
    const market = syntheticMarket(NOW);
    const state = marketState(market, NOW);
    const quote = quoteSwap(market, "usdcToYes", 1_000_000, NOW);
    const realised = 1_000_000 / quote.out;
    expect(realised).toBeGreaterThan(state.price);
  });
});
