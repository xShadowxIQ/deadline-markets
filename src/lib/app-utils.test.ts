import { describe, expect, it } from "vitest";
import { formatCountdown } from "./format";
import { marketRoute, readRoute, simulateRoute } from "./route";
import { formatDate, friendlyError } from "./view";

describe("app routing and time display", () => {
  it("routes only numeric on-chain market ids", () => {
    expect(readRoute("#/market/42")).toEqual({ view: "market", id: "42" });
    expect(readRoute("#/market/not-a-number")).toEqual({ view: "home" });
    expect(marketRoute(42n)).toBe("#/market/42");
  });

  it("routes the rule simulator and ignores unknown paths", () => {
    expect(readRoute("#/simulate")).toEqual({ view: "simulate" });
    expect(readRoute("#/simulate/extra")).toEqual({ view: "home" });
    expect(simulateRoute()).toBe("#/simulate");
  });

  it("shows a compact live countdown and a terminal ended state", () => {
    expect(formatCountdown(90061)).toBe("1d 1h");
    expect(formatCountdown(3661)).toBe("1h 1m");
    expect(formatCountdown(61)).toBe("1m 1s");
    expect(formatCountdown(0)).toBe("Ended");
  });

  it("labels the full deadline date and year in UTC", () => {
    const rendered = formatDate(1797019941);
    expect(rendered).toContain("Dec 11, 2026");
    expect(rendered).toContain("UTC");
  });

  it("explains a GitHub rate limit without implying an outcome was submitted", () => {
    const message = friendlyError(new Error("GitHub issue timeline returned 403 (GitHub rate limit reached)"));
    expect(message).toContain("rate-limiting this IP");
    expect(message).toContain("No outcome was submitted");
    expect(message).toContain("another network");
  });

  it("explains the pm-AMM compute-unit limit instead of showing a raw program error", () => {
    const message = friendlyError(new Error("Program failed to complete: exceeded CUs meter at BPF instruction"));
    expect(message).toContain("compute limit");
    expect(message).toContain("deposit_liquidity");
    expect(message).toContain("Trading still works");
  });
});
