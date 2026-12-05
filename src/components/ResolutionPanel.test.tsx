// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ResolutionPanel } from "./ResolutionPanel";
import { fetchIssueResolution } from "../lib/github-api";

vi.mock("../lib/github-api", () => ({
  fetchIssueResolution: vi.fn(async () => {
    throw new Error("GitHub issue timeline returned 403 (GitHub rate limit reached)");
  }),
}));

const market = {
  id: "42",
  issue: { owner: "acme", repo: "rocket", number: 7 },
  endTs: Math.floor(Date.parse("2026-12-08T16:00:00Z") / 1000),
  authority: "creator",
  state: { expired: true },
  pda: null,
};

function renderPanel() {
  return render(<ResolutionPanel
    market={market as never}
    client={null}
    publicKey={null}
    onChanged={vi.fn()}
  />);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ResolutionPanel trust and evidence failures", () => {
  it("states that the GitHub proposal cannot prevent a different on-chain submission", () => {
    renderPanel();
    expect(screen.getByText(/UI proposes the GitHub result/)).toBeTruthy();
    expect(screen.getByText(/cannot stop the creator submitting something else on-chain/)).toBeTruthy();
  });

  it("shows a shared-IP rate-limit fallback and does not fabricate a result", async () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Check GitHub evidence" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("rate-limiting this IP");
    expect(alert.textContent).toContain("No outcome was submitted");
    expect(screen.queryByText("GITHUB SAYS")).toBeNull();
    expect(fetchIssueResolution).toHaveBeenCalledOnce();
  });
});
