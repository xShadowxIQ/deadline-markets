// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { useBurnerWallet } from "./useBurnerWallet";

const ensureFunded = vi.fn();
const getBalances = vi.fn();
const connectInjectedWallet = vi.fn();
const detectInjectedProvider = vi.fn();

vi.mock("../lib/burner", () => ({
  DEVNET: { rpc: "https://api.devnet.solana.com", programId: {}, usdcMint: {}, faucetUrl: "" },
  LOW: { sol: 0.02, usdc: 10 },
  LOW_FOR_CREATE: { sol: 0.05, usdc: 10 },
  createBurnerClient: () => null,
  ensureFunded: (...args: unknown[]) => ensureFunded(...args),
  exportBurner: () => "",
  getBalances: (...args: unknown[]) => getBalances(...args),
  importBurner: () => null,
  loadOrCreateBurner: () => ({ publicKey: { toBase58: () => "Burner11111111111111111111111111111111" } }),
  resetBurner: () => undefined,
}));

vi.mock("../lib/injected-wallet", () => ({
  connectInjectedWallet: (...args: unknown[]) => connectInjectedWallet(...args),
  createInjectedClient: () => ({ programId: { toBase58: () => "program" } }),
  detectInjectedProvider: (...args: unknown[]) => detectInjectedProvider(...args),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  detectInjectedProvider.mockReturnValue(null);
});

describe("connecting a wallet the visitor already has", () => {
  it("offers the connect action only when a wallet is installed", async () => {
    detectInjectedProvider.mockReturnValue({ connect: () => undefined });
    getBalances.mockResolvedValue({ sol: 1, usdc: 500 });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.externalAvailable).toBe(true));
  });

  it("blocks trading when the visitor switches account instead of using the burner", async () => {
    let accountChanged: (() => void) | undefined;
    detectInjectedProvider.mockReturnValue({
      connect: () => undefined,
      on: (event: string, handler: () => void) => { if (event === "accountChanged") accountChanged = handler; },
    });
    connectInjectedWallet.mockResolvedValue("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
    getBalances.mockResolvedValue({ sol: 1, usdc: 500 });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.externalAvailable).toBe(true));
    await result.current.connectExternalWallet();
    await waitFor(() => expect(result.current.externalAddress).toBe("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf"));
    // The wallet switches accounts.
    (accountChanged as (() => void) | undefined)?.();
    await waitFor(() => expect(result.current.status).toBe("wallet-changed"));
    // No client at all: nothing can be signed, and the burner is NOT used.
    expect(result.current.client).toBeNull();
    expect(result.current.externalAddress).toBeNull();
    expect(result.current.error).toMatch(/we will not switch you to a different wallet/i);
  });

  it("never falls back to the burner when a reconnect fails", async () => {
    let accountChanged: (() => void) | undefined;
    detectInjectedProvider.mockReturnValue({
      connect: () => undefined,
      on: (event: string, handler: () => void) => { if (event === "accountChanged") accountChanged = handler; },
    });
    connectInjectedWallet.mockResolvedValueOnce("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
    getBalances.mockResolvedValue({ sol: 1, usdc: 500 });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.externalAvailable).toBe(true));
    await result.current.connectExternalWallet();
    await waitFor(() => expect(result.current.externalAddress).toBe("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf"));
    // The visitor switches account, then dismisses the reconnect prompt.
    (accountChanged as (() => void) | undefined)?.();
    await waitFor(() => expect(result.current.status).toBe("wallet-changed"));
    connectInjectedWallet.mockRejectedValueOnce(new Error("User rejected the request"));
    await result.current.connectExternalWallet();
    await waitFor(() => expect(result.current.status).toBe("error"));
    // The burner must NOT sign: the visitor chose their own wallet.
    expect(result.current.client).toBeNull();
    expect(result.current.externalAddress).toBeNull();
  });

  it("switches to the connected wallet and can switch back", async () => {
    detectInjectedProvider.mockReturnValue({ connect: () => undefined });
    connectInjectedWallet.mockResolvedValue("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
    getBalances.mockResolvedValue({ sol: 1, usdc: 500 });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.externalAvailable).toBe(true));
    await expect(result.current.connectExternalWallet()).resolves.toBe("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
    await waitFor(() => expect(result.current.externalAddress).toBe("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf"));
    result.current.disconnectExternalWallet();
    await waitFor(() => expect(result.current.externalAddress).toBeNull());
  });
});

describe("burner wallet resilience", () => {
  it("treats a wallet with enough SOL for a trade as funded", async () => {
    // A swap needs ~0.0005 SOL in fees plus ~0.002 SOL for the token account.
    getBalances.mockResolvedValue({ sol: 0.03, usdc: 1000 });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(ensureFunded).not.toHaveBeenCalled();
  });

  it("does not call the faucet on load: browsing must not spend RPC budget", async () => {
    getBalances.mockResolvedValue({ sol: 0, usdc: 0 });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("unfunded"));
    expect(ensureFunded).not.toHaveBeenCalled();
  });

  it("only needs the mUSDC the trade actually costs", async () => {
    // A wallet with 6 mUSDC can still trade 5 mUSDC: the floor follows the
    // trade size, so we must not ask the faucet for a flat 10.
    getBalances.mockResolvedValue({ sol: 0.2, usdc: 6 });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("unfunded"));
    await expect(result.current.fundIfNeeded(5)).resolves.toBe(true);
    expect(ensureFunded).not.toHaveBeenCalled();
  });

  it("asks the faucet only when the visitor wants to trade", async () => {
    getBalances.mockResolvedValue({ sol: 0, usdc: 0 });
    ensureFunded.mockResolvedValue({ balances: { sol: 0.2, usdc: 1000 }, fund: { funded: true, signature: "sig", usdc: 1000, sol: 0.2 } });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("unfunded"));
    await expect(result.current.fundIfNeeded()).resolves.toBe(true);
    expect(ensureFunded).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.status).toBe("ready"));
  });

  it("does not block a trade when the balance read itself fails", async () => {
    // Unknown balance: the chain should decide, not a failed balance read.
    getBalances.mockRejectedValue(new Error("429 : Connection rate limits exceeded"));
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("error"));
    await expect(result.current.fundIfNeeded()).resolves.toBe(true);
  });

  it("reports an RPC failure while funding instead of throwing an unhandled error", async () => {
    getBalances.mockResolvedValue({ sol: 0, usdc: 0 });
    ensureFunded.mockRejectedValue(new Error("429 : Connection rate limits exceeded"));
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("unfunded"));
    await expect(result.current.fundIfNeeded()).resolves.toBe(false);
    // friendlyError turns the raw 429 into guidance instead of a stack message.
    await waitFor(() => expect(result.current.error).toMatch(/devnet rpc is busy/i));
    expect(result.current.error).not.toMatch(/stack|at Object/i);
  });

  it("keeps the page usable when a balance refresh fails", async () => {
    getBalances.mockResolvedValue({ sol: 0.2, usdc: 1000 });
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    getBalances.mockRejectedValue(new Error("429 : Connection rate limits exceeded"));
    await expect(result.current.refresh()).resolves.toBeUndefined();
    expect(result.current.balances).toEqual({ sol: 0.2, usdc: 1000 });
    expect(result.current.status).toBe("ready");
  });
});
