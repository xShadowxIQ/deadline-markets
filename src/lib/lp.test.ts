import { describe, expect, it } from "vitest";
import { buildLpView } from "./lp";

const base = {
  price: 0.5,
  lEff: 122_893_498,
  lZero: 161_158,
  totalSharesRaw: 50_000_000,
  endTs: 1_800_000_000,
  now: 1_790_000_000,
  position: null,
  amountHuman: 0,
};

describe("LP view", () => {
  it("reports pool value, daily LVR and the LP's own share from raw units", () => {
    const view = buildLpView({
      ...base,
      position: { sharesRaw: 25_000_000, collateralDepositedRaw: 25_000_000, excessYesRaw: 0, excessNoRaw: 0 },
    });
    expect(view.poolValueUsdc).toBeGreaterThan(40);
    expect(view.poolValueUsdc).toBeLessThan(60);
    expect(view.expectedDailyLvrUsdc).toBeGreaterThan(0);
    expect(view.myShares).toBe(25);
    expect(view.depositedUsdc).toBe(25);
    expect(view.myPoolSharePct).toBe(50);
  });

  it("simulates a deposit in human units and keeps the pool-share ratio consistent", () => {
    const view = buildLpView({ ...base, amountHuman: 10 });
    expect(view.simulatedShares).toBeGreaterThan(9);
    expect(view.simulatedShares).toBeLessThan(11);
    expect(view.simulatedPoolSharePct).toBeGreaterThan(15);
    expect(view.simulatedPoolSharePct).toBeLessThan(20);
  });

  it("states the expected terminal value as half the deposit under the paper's assumption", () => {
    const view = buildLpView({ ...base, amountHuman: 20 });
    expect(view.expectedAtExpiryUsdc).toBeCloseTo(10, 6);
  });

  it("keeps residual value visible when an LP has pending dC_t", () => {
    const view = buildLpView({
      ...base,
      position: { sharesRaw: 1_000_000, collateralDepositedRaw: 2_000_000, excessYesRaw: 300_000, excessNoRaw: 200_000 },
    });
    expect(view.pendingResidualsUsdc).toBeCloseTo(0.5, 6);
  });
});
