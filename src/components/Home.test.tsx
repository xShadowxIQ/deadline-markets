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
    render(<Home markets={[]} loading={false} onCreate={vi.fn()} client={null} />);
    const link = screen.getByRole("link", { name: /external demo market/i });
    expect(link.getAttribute("href")).toBe("#/market/202847948557821");
    expect(screen.getByRole("link", { name: /watch the 88s demo/i }).getAttribute("href"))
      .toContain("deadline-demo-v3.mp4");
  });

  it("explains why the pm-AMM beats the alternatives the sponsor asks about", () => {
    render(<Home markets={[]} loading={false} onCreate={vi.fn()} client={null} />);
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