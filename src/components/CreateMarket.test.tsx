// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CreateMarket } from "./CreateMarket";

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

describe("CreateMarket transaction state", () => {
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
});
