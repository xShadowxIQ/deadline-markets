// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RuleSimulator } from "./RuleSimulator";

const ISSUE = {
  title: "deposit_liquidity exceeds the 1.4M compute-unit limit",
  state: "closed",
  closed_at: "2026-11-20T10:00:00Z",
  html_url: "https://github.com/sparkfun-labs/pm-amm/issues/12",
  updated_at: "2026-11-20T10:00:00Z",
  user: { login: "someone" },
};

function mockGitHub(overrides: { timeline?: unknown[]; issue?: unknown } = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/timeline")) {
      return new Response(JSON.stringify(overrides.timeline ?? [{ event: "closed", created_at: "2026-11-20T10:00:00Z" }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify(overrides.issue ?? ISSUE), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("rule simulator", () => {
  it("shows the deterministic verdict and the GitHub evidence behind it", async () => {
    vi.stubGlobal("fetch", mockGitHub());
    render(<RuleSimulator defaultIssueUrl="https://github.com/sparkfun-labs/pm-amm/issues/12" />);

    fireEvent.click(screen.getByRole("button", { name: /run simulation/i }));

    await waitFor(() => expect(screen.getByText(/verdict/i)).toBeTruthy());
    expect(screen.getByText("YES")).toBeTruthy();
    expect(screen.getByText(/GitHub recorded the issue closed at/)).toBeTruthy();
    expect(screen.getByText(/simulation only/i)).toBeTruthy();
  });

  it("keeps the verdict attached to the run, not to the form", async () => {
    vi.stubGlobal("fetch", mockGitHub());
    render(<RuleSimulator defaultIssueUrl="https://github.com/sparkfun-labs/pm-amm/issues/12" />);

    fireEvent.click(screen.getByRole("button", { name: /run simulation/i }));
    await waitFor(() => expect(screen.getByText("YES")).toBeTruthy());

    const labelBefore = screen.getByText(/verdict at/i).textContent;
    // Change the deadline without running again.
    fireEvent.change(screen.getByLabelText("Deadline"), { target: { value: "7d" } });
    expect(screen.getByText(/verdict at/i).textContent).toBe(labelBefore);
    expect(screen.getByText(/inputs changed/i)).toBeTruthy();
  });

  it("reports a close followed by a reopen before the deadline as NO", async () => {
    vi.stubGlobal("fetch", mockGitHub({
      issue: { ...ISSUE, state: "open", closed_at: null },
      timeline: [
        { event: "closed", created_at: "2026-11-20T10:00:00Z" },
        { event: "reopened", created_at: "2026-11-25T10:00:00Z" },
      ],
    }));
    render(<RuleSimulator defaultIssueUrl="https://github.com/sparkfun-labs/pm-amm/issues/12" />);

    fireEvent.click(screen.getByRole("button", { name: /run simulation/i }));

    await waitFor(() => expect(screen.getByText("NO")).toBeTruthy());
    expect(screen.getByText(/GitHub recorded the issue reopened at/)).toBeTruthy();
  });

  it("explains a GitHub rate limit instead of failing silently", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", {
      status: 403,
      headers: { "x-ratelimit-remaining": "0", "content-type": "application/json" },
    })));
    render(<RuleSimulator defaultIssueUrl="https://github.com/sparkfun-labs/pm-amm/issues/12" />);

    fireEvent.click(screen.getByRole("button", { name: /run simulation/i }));

    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/rate.limit/i));
  });

  it("rejects a URL that is not a public GitHub issue", async () => {
    vi.stubGlobal("fetch", mockGitHub());
    render(<RuleSimulator defaultIssueUrl="https://github.com/sparkfun-labs/pm-amm/issues/12" />);

    fireEvent.change(screen.getByLabelText(/issue url/i), { target: { value: "https://example.com/nope" } });
    fireEvent.click(screen.getByRole("button", { name: /run simulation/i }));

    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/github issue url/i));
  });

  it("uses the issue URL currently in the field, not a stale one", async () => {
    const fetcher = mockGitHub();
    vi.stubGlobal("fetch", fetcher);
    render(<RuleSimulator defaultIssueUrl="https://github.com/sparkfun-labs/pm-amm/issues/12" />);

    // A user can edit the field and hit Run immediately: the submitted URL must
    // be the one on screen, never the previous value.
    fireEvent.change(screen.getByLabelText(/issue url/i), { target: { value: "https://github.com/xShadowxIQ/deadline-markets/issues/1" } });
    fireEvent.click(screen.getByRole("button", { name: /run simulation/i }));

    await waitFor(() => expect(screen.getByText(/verdict/i)).toBeTruthy());
    const calledUrls = fetcher.mock.calls.map((call) => String(call[0]));
    expect(calledUrls.some((url) => url.includes("/xShadowxIQ/deadline-markets/issues/1"))).toBe(true);
    expect(calledUrls.some((url) => url.includes("/sparkfun-labs/pm-amm/issues/12"))).toBe(false);
  });

  it("shares the simulation with a deep link to the same issue", async () => {
    vi.stubGlobal("fetch", mockGitHub());
    render(<RuleSimulator defaultIssueUrl="https://github.com/sparkfun-labs/pm-amm/issues/12" />);

    fireEvent.click(screen.getByRole("button", { name: /run simulation/i }));
    await waitFor(() => expect(screen.getByText(/verdict/i)).toBeTruthy());

    const xLink = screen.getByRole("link", { name: /share on x/i });
    const href = xLink.getAttribute("href") ?? "";
    expect(href).toContain("simulate");
    expect(href).toContain(encodeURIComponent("sparkfun-labs/pm-amm#12"));
  });

  it("offers to open a market on the simulated issue", async () => {
    vi.stubGlobal("fetch", mockGitHub());
    const onCreateMarket = vi.fn();
    render(<RuleSimulator defaultIssueUrl="https://github.com/sparkfun-labs/pm-amm/issues/12" onCreateMarket={onCreateMarket} />);

    fireEvent.click(screen.getByRole("button", { name: /run simulation/i }));
    await waitFor(() => expect(screen.getByText(/verdict/i)).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /create a market on this issue/i }));
    expect(onCreateMarket).toHaveBeenCalledWith("https://github.com/sparkfun-labs/pm-amm/issues/12");
  });
});
