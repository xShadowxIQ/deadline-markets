// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Home } from "./Home";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Home judge path and pm-AMM reasoning", () => {
  it("gives a judge a one-click path to the external demo market", () => {
    render(<Home markets={[]} summaries={[]} stale={false} loading={false} onCreate={vi.fn()} client={null} />);
    const link = screen.getByRole("link", { name: /external demo market/i });
    expect(link.getAttribute("href")).toBe("#/market/202847948557821");
    expect(screen.getByRole("link", { name: /watch the 95s demo/i }).getAttribute("href"))
      .toContain("deadline-demo-v3.mp4");
  });

  it("renders the board from published summaries when the chain read is unavailable", () => {
    render(<Home
      markets={[]}
      summaries={[{
        id: "202847948557821",
        pda: "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf",
        issue: { owner: "sparkfun-labs", repo: "pm-amm", number: 12 },
        endTs: 1797200000,
        price: 0.5,
        resolved: false,
        winner: null,
        expired: false,
        secondsLeft: 86400,
        stale: true,
      }]}
      stale
      loading={false}
      onCreate={vi.fn()}
      client={null}
    />);
    const row = screen.getByText(/sparkfun-labs\/pm-amm#12/);
    expect(row).toBeTruthy();
    expect(document.querySelector(".chain-label")?.textContent).toMatch(/LAST PUBLISHED STATE/i);
  });

  it("explains why the pm-AMM beats the alternatives the sponsor asks about", () => {
    render(<Home markets={[]} summaries={[]} stale={false} loading={false} onCreate={vi.fn()} client={null} />);
    const section = document.querySelector("#why-pmamm");
    expect(section).toBeTruthy();
    const text = section?.textContent ?? "";
    expect(text).toContain("order books");
    expect(text).toContain("constant-product");
    expect(text).toContain("LMSR");
    expect(text).toContain("parimutuel");
    expect(text).toContain("uniform loss-versus-rebalancing");
  });
});