import { describe, expect, it } from "vitest";
import type { MarketAccount } from "@pm-amm/sdk";
import { priceImpactTable, priceAfterBuy, priceAfterSell } from "./impact";
import { marketState, quoteSwap } from "./pm-amm-helpers";

/** The few BN methods the helpers use. */
class FakeBN {
  constructor(private readonly value: number | bigint) {}
  toNumber(): number { return Number(this.value); }
  toString(): string { return this.value.toString(); }
}

/**
 * A market the program could actually produce: a 50/50 pool with 100 mUSDC of
 * liquidity. On the curve, x = y = L * phi(0) (pm_math.rs:423-439) — NOT L/2.
 */
function syntheticMarket(now: number): MarketAccount {
  const endTs = now + 6 * 24 * 3600;
  const lZeroRaw = BigInt(Math.round((100 * 1e6 / Math.sqrt(6 * 24 * 3600)) * 2 ** 48));
  const phi0 = 0.3989422804014327;
  const half = BigInt(Math.round(100 * 1e6 * phi0)) * (BigInt(2) ** BigInt(48));
  return {
    endTs: new FakeBN(endTs),
    startTs: new FakeBN(now - 3600),
    lastAccrualTs: new FakeBN(now),
    lZero: new FakeBN(lZeroRaw),
    reserveYes: new FakeBN(half),
    reserveNo: new FakeBN(half),
    resolved: false,
    winningSide: 0,
  } as unknown as MarketAccount;
}

const NOW = 1_800_000_000;

describe("price impact table", () => {
  it("reports the pool's VALUE, not the liquidity parameter L_eff", () => {
    const market = syntheticMarket(NOW);
    const { poolUsdc } = priceImpactTable(market, "usdcToYes", [1], NOW);
    // L_eff is 100 mUSDC; the pool's value is L * phi(0) ~= 39.9 mUSDC.
    expect(poolUsdc).toBeLessThan(100);
    expect(poolUsdc).toBeCloseTo(39.89, 1);
  });

  it("quotes bigger buys at a worse average price", () => {
    const market = syntheticMarket(NOW);
    const { rows } = priceImpactTable(market, "usdcToYes", [1, 5, 25], NOW);
    expect(rows.length).toBe(3);
    const prices = rows.map((row) => row.avgPrice);
    expect(prices[0]).toBeLessThan(prices[1]);
    expect(prices[1]).toBeLessThan(prices[2]);
  });

  it("matches the app's own quote for every direction", () => {
    const market = syntheticMarket(NOW);
    for (const direction of ["usdcToYes", "usdcToNo", "yesToUsdc", "noToUsdc"] as const) {
      const { rows } = priceImpactTable(market, direction, [5], NOW);
      const quote = quoteSwap(market, direction, 5 * 1e6, NOW);
      expect(rows[0].outRaw).toBe(quote.out);
      expect(rows[0].feeUsdc).toBeCloseTo(quote.fee / 1e6, 6);
    }
  });

  it("moves the pool price up on a buy and down on a sell of the same side", () => {
    const market = syntheticMarket(NOW);
    const state = marketState(market, NOW);
    const buy = priceImpactTable(market, "usdcToYes", [5], NOW).rows[0];
    const sell = priceImpactTable(market, "yesToUsdc", [5], NOW).rows[0];
    expect(buy.priceAfter).toBeGreaterThan(state.price);
    expect(sell.priceAfter).toBeLessThan(state.price);
  });

  it("labels the traded size in the right unit", () => {
    const market = syntheticMarket(NOW);
    // A buy trades mUSDC; a sell trades outcome TOKENS (and receives mUSDC).
    expect(priceImpactTable(market, "usdcToYes", [1], NOW).rows[0].sizeUnit).toBe("mUSDC");
    expect(priceImpactTable(market, "yesToUsdc", [1], NOW).rows[0].sizeUnit).toBe("YES");
    expect(priceImpactTable(market, "noToUsdc", [1], NOW).rows[0].sizeUnit).toBe("NO");
    expect(priceImpactTable(market, "noToUsdc", [1], NOW).rows[0].unit).toBe("mUSDC");
  });

  it("labels the average price with the side it is about", () => {
    const market = syntheticMarket(NOW);
    expect(priceImpactTable(market, "usdcToYes", [1], NOW).rows[0].avgSide).toBe("YES");
    expect(priceImpactTable(market, "yesToUsdc", [1], NOW).rows[0].avgSide).toBe("YES");
    expect(priceImpactTable(market, "usdcToNo", [1], NOW).rows[0].avgSide).toBe("NO");
    expect(priceImpactTable(market, "noToUsdc", [1], NOW).rows[0].avgSide).toBe("NO");
  });

  it("labels the unit for each direction", () => {
    const market = syntheticMarket(NOW);
    expect(priceImpactTable(market, "usdcToYes", [1], NOW).rows[0].unit).toBe("YES");
    expect(priceImpactTable(market, "usdcToNo", [1], NOW).rows[0].unit).toBe("NO");
    expect(priceImpactTable(market, "yesToUsdc", [1], NOW).rows[0].unit).toBe("mUSDC");
  });

  it("charges the 2% swap fee on the mUSDC leg", () => {
    const market = syntheticMarket(NOW);
    const { rows } = priceImpactTable(market, "usdcToYes", [1], NOW);
    expect(rows[0].feeUsdc).toBeCloseTo(0.02, 6);
  });

  it("returns no rows for a resolved market", () => {
    const market = { ...syntheticMarket(NOW), resolved: true } as MarketAccount;
    const { rows } = priceImpactTable(market, "usdcToYes", [1, 5], NOW);
    expect(rows).toHaveLength(0);
  });

  it("computes the after-price from the same state", () => {
    const market = syntheticMarket(NOW);
    const state = marketState(market, NOW);
    expect(priceAfterBuy(state, "usdcToYes", 1_000_000, 980_000)).toBeGreaterThan(state.price);
    expect(priceAfterSell(state, "yesToUsdc", 1_000_000)).toBeLessThan(state.price);
  });
});
