// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { useBurnerWallet } from "./useBurnerWallet";

const ensureFunded = vi.fn();
const getBalances = vi.fn();

vi.mock("../lib/burner", () => ({
  DEVNET: { rpc: "https://api.devnet.solana.com", programId: {}, usdcMint: {}, faucetUrl: "" },
  createBurnerClient: () => null,
  ensureFunded: (...args: unknown[]) => ensureFunded(...args),
  exportBurner: () => "",
  getBalances: (...args: unknown[]) => getBalances(...args),
  importBurner: () => null,
  loadOrCreateBurner: () => ({ publicKey: { toBase58: () => "Burner11111111111111111111111111111111" } }),
  resetBurner: () => undefined,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("burner wallet resilience", () => {
  it("reports an RPC failure while funding instead of throwing an unhandled error", async () => {
    ensureFunded.mockRejectedValue(new Error("429 : Connection rate limits exceeded"));
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("error"));
    // friendlyError turns the raw 429 into guidance instead of a stack message.
    expect(result.current.error).toMatch(/devnet rpc is busy/i);
    expect(result.current.error).not.toMatch(/stack|at Object/i);
  });

  it("keeps the page usable when a balance refresh fails", async () => {
    ensureFunded.mockResolvedValue({ balances: { sol: 0.2, usdc: 1000 }, fund: { funded: true, signature: "sig", usdc: 1000, sol: 0.2 } });
    getBalances.mockRejectedValue(new Error("429 : Connection rate limits exceeded"));
    const { result } = renderHook(() => useBurnerWallet());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await expect(result.current.refresh()).resolves.toBeUndefined();
    expect(result.current.balances).toEqual({ sol: 0.2, usdc: 1000 });
    expect(result.current.status).toBe("ready");
  });
});
