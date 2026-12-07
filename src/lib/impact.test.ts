import { describe, expect, it } from "vitest";

/** The few BN methods the helpers use. */
class FakeBN {
  constructor(private readonly value: number | bigint) {}
  toNumber(): number { return Number(this.value); }
  toString(): string { return this.value.toString(); }
}
import type { MarketAccount } from "@pm-amm/sdk";
import { priceImpactTable, priceAfterBuy } from "./impact";
import { marketState } from "./pm-amm-helpers";

/** A market at 50/50 with a 100 mUSDC pool, as the program would see it. */
function syntheticMarket(now: number): MarketAccount {
  const endTs = now + 6 * 24 * 3600;
  const lZeroRaw = BigInt(Math.round(100 / Math.sqrt(6 * 24 * 3600) * 2 ** 48));
  // Consistent reserves for a 50/50 pool with L_eff = 100 mUSDC:
  // x = y = L/2.
  const half = BigInt(Math.round(50 * 1e6)) * (BigInt(2) ** BigInt(48));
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

describe("price impact table", () => {
  const now = 1_800_000_000;

  it("quotes bigger trades at a worse average price", () => {
    const market = syntheticMarket(now);
    const { rows } = priceImpactTable(market, [1, 5, 25], now);
    expect(rows.length).toBe(3);
    const prices = rows.map((row) => row.avgPrice);
    expect(prices[0]).toBeLessThan(prices[1]);
    expect(prices[1]).toBeLessThan(prices[2]);
  });

  it("keeps the realised average price above the mid price for a buy", () => {
    const market = syntheticMarket(now);
    const { rows, price } = priceImpactTable(market, [1, 5], now);
    expect(price).toBeCloseTo(0.5, 2);
    for (const row of rows) {
      expect(row.avgPrice).toBeGreaterThan(price);
    }
  });

  it("moves the pool price up after a buy", () => {
    const market = syntheticMarket(now);
    const { rows } = priceImpactTable(market, [5], now);
    expect(rows[0].priceAfter).toBeGreaterThan(0.5);
  });

  it("charges the 2% swap fee on the mUSDC leg", () => {
    const market = syntheticMarket(now);
    const { rows } = priceImpactTable(market, [1], now);
    expect(rows[0].feeUsdc).toBeCloseTo(0.02, 6);
  });

  it("returns no rows for a resolved market", () => {
    const market = { ...syntheticMarket(now), resolved: true } as MarketAccount;
    const { rows } = priceImpactTable(market, [1, 5], now);
    expect(rows).toHaveLength(0);
  });

  it("computes the after-price from the same state", () => {
    const market = syntheticMarket(now);
    const state = marketState(market, now);
    expect(priceAfterBuy(state, 1_000_000, 980_000)).toBeGreaterThan(state.price);
  });
});
