import { describe, expect, it } from "vitest";
import { extractSwapActivity, summarizeActivity } from "./activity";
import type { ActivityTransaction } from "./activity";

const creator = "CreatorWallet1111111111111111111111111111111";

describe("market activity summarizer", () => {
  it("counts swaps and traders while excluding the market creator", () => {
    const transactions: ActivityTransaction[] = [
      { feePayer: "TraderA", failed: false, swaps: 1, usdcDeltaRaw: 2_000_000, blockTime: 1_000 },
      { feePayer: "TraderB", failed: false, swaps: 1, usdcDeltaRaw: 1_000_000, blockTime: 2_000 },
      { feePayer: creator, failed: false, swaps: 1, usdcDeltaRaw: 5_000_000, blockTime: 3_000 },
    ];
    const summary = summarizeActivity(transactions, { creatorWallet: creator });
    expect(summary.swaps).toBe(3);
    expect(summary.traders).toBe(2);
    expect(summary.volumeUsdc).toBe(8);
    expect(summary.swapFeesUsdc).toBeCloseTo(0.16, 6);
    expect(summary.protocolFeesUsdc).toBeCloseTo(0.08, 6);
    expect(summary.creatorFeesUsdc).toBeCloseTo(0.08, 6);
    expect(summary.lastSwapAt).toBe(new Date(3_000 * 1000).toISOString());
  });

  it("ignores failed transactions and transactions without swaps", () => {
    const summary = summarizeActivity([
      { feePayer: "TraderA", failed: true, swaps: 1, usdcDeltaRaw: 9_000_000, blockTime: 1_000 },
      { feePayer: "TraderB", failed: false, swaps: 0, usdcDeltaRaw: 4_000_000, blockTime: 2_000 },
    ], {});
    expect(summary.swaps).toBe(0);
    expect(summary.traders).toBe(0);
    expect(summary.volumeUsdc).toBe(0);
    expect(summary.lastSwapAt).toBeNull();
  });

  it("extracts swap count and the USDC leg from a parsed transaction", () => {
    const mint = "MockUsdc11111111111111111111111111111111";
    const transaction = {
      transaction: {
        message: {
          accountKeys: [{ pubkey: { toBase58: () => "TraderA" } }],
          instructions: [{ programId: { equals: () => true }, data: "encoded" }],
        },
      },
      meta: {
        err: null,
        preTokenBalances: [{ accountIndex: 1, mint, owner: "TraderA", uiTokenAmount: { amount: "10000000" } }],
        postTokenBalances: [{ accountIndex: 1, mint, owner: "TraderA", uiTokenAmount: { amount: "8000000" } }],
      },
      blockTime: 1_700_000_000,
    };
    const extracted = extractSwapActivity(transaction as never, {
      programId: {} as never,
      usdcMint: mint,
      decodeInstruction: () => ({ name: "swap" }),
    });
    expect(extracted).toEqual({
      feePayer: "TraderA",
      failed: false,
      swaps: 1,
      usdcDeltaRaw: 2_000_000,
      blockTime: 1_700_000_000,
    });
  });
});
