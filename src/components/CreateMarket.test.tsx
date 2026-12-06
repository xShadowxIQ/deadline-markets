// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CreateMarket } from "./CreateMarket";
import { fetchGitHubIssue } from "../lib/github-api";

vi.mock("../lib/github-api", () => ({
  fetchGitHubIssue: vi.fn(async () => ({
    title: "Open roadmap issue",
    state: "open",
    closed_at: null,
    html_url: "https://github.com/acme/rocket/issues/1",
    updated_at: "2026-12-04T12:00:00Z",
    user: { login: "ada" },
  })),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("CreateMarket dialog", () => {
  it("keeps the keyboard inside the dialog and defaults to a real deadline", async () => {
    render(<CreateMarket client={null as never} onClose={vi.fn()} onCreated={vi.fn()} />);
    // A market must not default to expiring in six minutes.
    const selected = document.querySelector(".duration-options button.selected")?.textContent;
    expect(selected).toMatch(/24 hours|7 days/i);
    await waitFor(() => {
      expect(document.querySelector(".create-modal")?.contains(document.activeElement)).toBe(true);
    });
  });
});

describe("CreateMarket transaction state", () => {
  it("prefills the issue URL when opened from the simulator", () => {
    render(<CreateMarket client={null as never} onClose={vi.fn()} onCreated={vi.fn()} initialIssueUrl="https://github.com/acme/rocket/issues/7" />);
    const input = screen.getByLabelText("PUBLIC GITHUB ISSUE") as HTMLInputElement;
    expect(input.value).toBe("https://github.com/acme/rocket/issues/7");
  });

  it("locks issue editing while the create transaction is pending", async () => {
    let resolveTransaction!: (value: { marketId: number }) => void;
    const createMarket = vi.fn(() => new Promise<{ marketId: number }>((resolve) => {
      resolveTransaction = resolve;
    }));
    const client = { send: { createMarket } };
    const onCreated = vi.fn();
    render(<CreateMarket client={client as never} onClose={vi.fn()} onCreated={onCreated} />);

    const input = screen.getByLabelText("PUBLIC GITHUB ISSUE") as HTMLInputElement;
    const originalUrl = "https://github.com/acme/rocket/issues/1";
    fireEvent.change(input, { target: { value: originalUrl } });
    fireEvent.click(screen.getByRole("button", { name: "Check issue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Create on Solana" }));
    await waitFor(() => expect(createMarket).toHaveBeenCalledOnce());

    try {
      expect(input.disabled).toBe(true);
      expect(screen.getByRole("button", { name: "Close" })).toHaveProperty("disabled", true);
      fireEvent.change(input, { target: { value: "https://github.com/acme/rocket/issues/2" } });
      expect(input.value).toBe(originalUrl);
    } finally {
      resolveTransaction({ marketId: 42 });
      await waitFor(() => expect(onCreated).toHaveBeenCalledWith("42"));
    }
  });

  it("revalidates a cached preview and rejects an issue that closed before creation", async () => {
    const createMarket = vi.fn(async () => ({ marketId: 42 }));
    const client = { send: { createMarket } };
    const openReceipt = {
      title: "Open roadmap issue", state: "open", closed_at: null,
      html_url: "https://github.com/acme/rocket/issues/1",
      updated_at: "2026-12-04T12:00:00Z", user: { login: "ada" },
    };
    vi.mocked(fetchGitHubIssue)
      .mockResolvedValueOnce(openReceipt)
      .mockResolvedValueOnce({ ...openReceipt, state: "closed", closed_at: "2026-12-04T12:30:00Z" });
    render(<CreateMarket client={client as never} onClose={vi.fn()} onCreated={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("PUBLIC GITHUB ISSUE"), {
      target: { value: "https://github.com/acme/rocket/issues/1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check issue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Create on Solana" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("already closed");
    expect(createMarket).not.toHaveBeenCalled();
  });
});
