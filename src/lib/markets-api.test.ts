import { describe, expect, it } from "vitest";
import { buildMarketsApi, settledYesPrice, winnerFromSide } from "./markets-api";
import type { ApiMarket } from "./markets-api";

function market(overrides: Partial<ApiMarket>): ApiMarket {
  return {
    id: "202847948557821",
    pda: "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf",
    name: "deadline:sparkfun-labs/pm-amm#12",
    issue: { owner: "sparkfun-labs", repo: "pm-amm", number: 12, url: "https://github.com/sparkfun-labs/pm-amm/issues/12" },
    endTs: 1_800_000_000,
    deadline: "2027-01-15T08:00:00.000Z",
    yesPrice: 0.5,
    resolved: false,
    winner: null,
    creator: "8EJdrvnfQiCpEELtAcLEX19Gdvkj2Db47egQH3SChYtn",
    appUrl: "",
    solscanUrl: "https://solscan.io/account/6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf?cluster=devnet",
    activity: { swaps: 3, traders: 0, volumeUsdc: 3.96, swapFeesUsdc: 0.079 },
    ...overrides,
  };
}

const meta = {
  generatedAt: "2026-12-06T05:00:00.000Z",
  network: "devnet",
  programId: "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
  collateralMint: "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
  appOrigin: "https://xshadowxiq.github.io/deadline-markets",
};

describe("winning-side encoding", () => {
  // PREDICT encodes Market.winningSide as 0 = unresolved, 1 = YES, 2 = NO.
  // Getting this backwards published the wrong winner for every settled market.
  it("maps the on-chain side to the right outcome", () => {
    expect(winnerFromSide(0)).toBeNull();
    expect(winnerFromSide(1)).toBe("yes");
    expect(winnerFromSide(2)).toBe("no");
  });

  it("settles the price to 1 or 0 instead of the stale pool price", () => {
    expect(settledYesPrice("yes")).toBe(1);
    expect(settledYesPrice("no")).toBe(0);
    expect(settledYesPrice(null)).toBe(0.5);
  });
});

describe("public markets API", () => {
  it("publishes each market's rule, deadline and evidence links", () => {
    const document = buildMarketsApi([market({})], meta);
    expect(document.count).toBe(1);
    expect(document.network).toBe("devnet");
    expect(document.programId).toBe(meta.programId);
    const [entry] = document.markets;
    expect(entry.name).toBe("deadline:sparkfun-labs/pm-amm#12");
    expect(entry.issue.url).toContain("/issues/12");
    expect(entry.deadline).toBe("2027-01-15T08:00:00.000Z");
    expect(entry.appUrl).toBe("https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821");
    expect(entry.solscanUrl).toContain("cluster=devnet");
  });

  it("orders markets by deadline so the document is stable", () => {
    const document = buildMarketsApi([
      market({ id: "2", endTs: 1_700_000_000 }),
      market({ id: "1", endTs: 1_800_000_000 }),
    ], meta);
    expect(document.markets.map((entry) => entry.id)).toEqual(["2", "1"]);
  });

  it("keeps activity null when a market has not traded yet", () => {
    const document = buildMarketsApi([market({ id: "3", activity: null })], meta);
    expect(document.markets[0].activity).toBeNull();
    expect(JSON.parse(JSON.stringify(document)).markets[0].activity).toBeNull();
  });
});
