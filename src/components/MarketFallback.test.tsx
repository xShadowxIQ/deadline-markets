// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MarketFallback } from "./MarketFallback";
import type { MarketSummary } from "../lib/markets";

vi.mock("../lib/github-api", () => ({
  fetchIssueResolution: vi.fn(async () => ({
    issue: { title: "deposit_liquidity exceeds the compute-unit limit", state: "open", user: { login: "someone" }, html_url: "https://github.com/o/r/issues/1" },
    events: [],
  })),
}));

const summary = {
  id: "202847948557821",
  pda: "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf",
  name: "deadline:sparkfun-labs/pm-amm#12",
  issue: { owner: "sparkfun-labs", repo: "pm-amm", number: 12 },
  endTs: 1_800_000_000,
  price: 0.505,
  resolved: false,
  winner: null,
} as unknown as MarketSummary;

describe("MarketFallback", () => {
  it("shows the rule, the deadline and the GitHub evidence without a chain read", async () => {
    render(<MarketFallback summary={summary} marketId="202847948557821" />);
    expect(screen.getAllByText(/resolution rule/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/deadline:sparkfun-labs\/pm-amm#12/)).toBeTruthy();
    expect(screen.getByText(/trust boundary/i)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/deposit_liquidity exceeds/i)).toBeTruthy());
    expect(screen.getByText(/OPEN/)).toBeTruthy();
    expect(screen.getByText(/@someone/)).toBeTruthy();
  });

  it("says plainly that live pricing needs a chain read", () => {
    render(<MarketFallback summary={summary} marketId="202847948557821" />);
    expect(screen.getAllByText(/live pricing and trading need a chain read/i).length).toBeGreaterThan(0);
  });
});
