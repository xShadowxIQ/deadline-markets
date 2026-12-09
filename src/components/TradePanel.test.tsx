// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TradePanel } from "./TradePanel";

// The pm-AMM helpers are the oracle for the slippage bound: stub them so the
// test can tell a quote made from the displayed price apart from one made from
// a fresh chain read.
const quoteSwap = vi.fn();
const minOutput = vi.fn((quote: { out: number }) => Math.floor(quote.out * 0.99));

vi.mock("../lib/pm-amm-helpers", () => ({
  quoteSwap: (account: unknown, direction: unknown, amount: unknown) => quoteSwap(account, direction, amount),
  minOutput: (quote: { out: number }) => minOutput(quote),
}));

function makeMarket() {
  return {
    pda: { toBase58: () => "MarketPda111111111111111111111111111111" },
    id: "202847948557821",
    endTs: Math.floor(Date.now() / 1000) + 3600,
    issue: { owner: "sparkfun-labs", repo: "pm-amm", number: 12 },
    state: { price: 0.5, expired: false, resolved: false, winner: null },
    account: { endTs: { toNumber: () => Math.floor(Date.now() / 1000) + 3600 } },
  };
}

function makeWallet(client: unknown, extra: Record<string, unknown> = {}) {
  return {
    client,
    publicKey: { toBase58: () => "Wallet1111111111111111111111111111111111" },
    connection: { getTokenAccountBalance: async () => ({ value: { amount: "0" } }) },
    balances: { sol: 0.2, usdc: 1000 },
    status: "ready",
    refresh: vi.fn(async () => {}),
    fundIfNeeded: vi.fn(async () => true),
    ...extra,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  quoteSwap.mockReset();
  minOutput.mockClear();
});

describe("trade slippage bound", () => {
  it("re-quotes from a fresh chain read so the bound matches the price sent at", async () => {
    // The displayed quote (from the rendered price) and the fresh chain quote differ.
    quoteSwap.mockImplementation((account: unknown) => (
      account === "fresh" ? { out: 1_900_000, fee: 20_000 } : { out: 1_951_000, fee: 20_000 }
    ));
    const swap = vi.fn(async (..._args: unknown[]) => "swapSignature");
    const client = {
      fetchMarket: vi.fn(async () => "fresh"),
      send: { swap },
    };
    render(<TradePanel market={makeMarket() as never} wallet={makeWallet(client) as never} onChanged={vi.fn(async () => {})} notify={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /buy yes/i }));

    await waitFor(() => expect(swap).toHaveBeenCalledTimes(1));
    // The swap used the minimum output of the FRESH quote (1,900,000 * 0.99).
    expect(swap.mock.calls[0][3]).toBe(Math.floor(1_900_000 * 0.99));
    expect(client.fetchMarket).toHaveBeenCalledTimes(1);
  });

  it("keeps the displayed quote when the fresh read fails", async () => {
    quoteSwap.mockReturnValue({ out: 1_951_000, fee: 20_000 });
    const swap = vi.fn(async (..._args: unknown[]) => "swapSignature");
    const client = {
      fetchMarket: vi.fn(async () => { throw new Error("429 Connection rate limits exceeded"); }),
      send: { swap },
    };
    render(<TradePanel market={makeMarket() as never} wallet={makeWallet(client) as never} onChanged={vi.fn(async () => {})} notify={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /buy yes/i }));

    await waitFor(() => expect(swap).toHaveBeenCalledTimes(1));
    expect(swap.mock.calls[0][3]).toBe(Math.floor(1_951_000 * 0.99));
  });

  it("tells the page when it is using the chain", async () => {
    quoteSwap.mockReturnValue({ out: 1_951_000, fee: 20_000 });
    const swap = vi.fn(async (..._args: unknown[]) => "swapSignature");
    const client = { fetchMarket: vi.fn(async () => "fresh"), send: { swap } };
    const onTradingChange = vi.fn();
    render(<TradePanel market={makeMarket() as never} wallet={makeWallet(client) as never} onChanged={vi.fn(async () => {})} notify={vi.fn()} onTradingChange={onTradingChange} />);

    fireEvent.click(screen.getByRole("button", { name: /buy yes/i }));

    await waitFor(() => expect(swap).toHaveBeenCalledTimes(1));
    expect(onTradingChange).toHaveBeenCalledWith(true);
    await waitFor(() => expect(onTradingChange).toHaveBeenCalledWith(false));
  });

  it("does not promise automatic funding while the faucet can refuse it", () => {
    // The sponsor's devnet deployment is switched off (402), so the unfunded
    // copy must not state that the first trade funds the wallet as a fact.
    quoteSwap.mockReturnValue({ out: 1_951_000, fee: 20_000 });
    const client = { fetchMarket: vi.fn(async () => "fresh"), send: { swap: vi.fn() } };
    render(
      <TradePanel
        market={makeMarket() as never}
        wallet={makeWallet(client, { status: "unfunded" }) as never}
        onChanged={vi.fn(async () => {})}
        notify={vi.fn()}
      />,
    );
    const note = document.body.textContent ?? "";
    expect(note).toMatch(/funds itself from the devnet faucet/i);
    // The promise is conditional, and the fallback is named.
    expect(note).toMatch(/when that faucet is up/i);
    expect(note).toMatch(/banner names the way forward/i);
  });

  it("funds the wallet first and stops when funding fails", async () => {
    quoteSwap.mockReturnValue({ out: 1_951_000, fee: 20_000 });
    const swap = vi.fn(async (..._args: unknown[]) => "swapSignature");
    const client = { fetchMarket: vi.fn(async () => "fresh"), send: { swap } };
    const fundIfNeeded = vi.fn(async () => false);
    render(<TradePanel market={makeMarket() as never} wallet={makeWallet(client, { fundIfNeeded }) as never} onChanged={vi.fn(async () => {})} notify={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /buy yes/i }));

    await waitFor(() => expect(fundIfNeeded).toHaveBeenCalledTimes(1));
    expect(swap).not.toHaveBeenCalled();
    expect(await screen.findByText(/could not be funded/i)).toBeTruthy();
  });
});
