import { describe, expect, it } from "vitest";
import { OUR_WALLETS } from "./traction";
import { extractSwapActivity, fetchMarketTransactions, summarizeActivity, summarizeTrades } from "./activity";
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

  it("never counts a wallet we caused to exist as a trader", () => {
    const ours = [...OUR_WALLETS][0];
    expect(ours).toBeTruthy();
    const summary = summarizeActivity([
      { feePayer: ours, failed: false, swaps: 1, usdcDeltaRaw: 1_000_000, blockTime: 1_000 },
      { feePayer: "TraderA", failed: false, swaps: 1, usdcDeltaRaw: 2_000_000, blockTime: 2_000 },
    ], { creatorWallet: creator });
    expect(summary.traders).toBe(1);
  });

  it("never counts a swap with no USDC leg as activity", () => {
    const summary = summarizeActivity([
      { feePayer: "TraderA", failed: false, swaps: 1, usdcDeltaRaw: 0, blockTime: 1_000 },
    ], { creatorWallet: creator });
    expect(summary.swaps).toBe(0);
    expect(summary.traders).toBe(0);
    expect(summary.volumeUsdc).toBe(0);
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

  it("treats a failed transaction as known, not as an incomplete read", async () => {
    const client = {
      programId: "Program11111111111111111111111111111111111111111",
      collateralMint: { toBase58: () => "MockUsdc11111111111111111111111111111111" },
      connection: {
        getSignaturesForAddress: async () => [
          { signature: "failedSig", err: { Err: "InsufficientFunds" } },
          { signature: "okSig" },
        ],
        getParsedTransaction: async () => ({
          transaction: { message: { accountKeys: [], instructions: [] } },
          meta: { err: null },
          blockTime: 1_700_000_000,
        }),
      },
    };
    const result = await fetchMarketTransactions(client as never, "MarketPda1111111111111111111111111111111" as never);
    // The failed signature is excluded, and the read is still considered complete.
    expect(result).toHaveLength(1);
  });

  it("reports an incomplete read when a transaction cannot be fetched", async () => {
    const client = {
      programId: "Program11111111111111111111111111111111111111111",
      collateralMint: { toBase58: () => "MockUsdc11111111111111111111111111111111" },
      connection: {
        getSignaturesForAddress: async () => [{ signature: "missingSig" }],
        getParsedTransaction: async () => { throw new Error("429 Connection rate limits exceeded"); },
      },
    };
    await expect(fetchMarketTransactions(client as never, "MarketPda1111111111111111111111111111111" as never))
      .rejects.toThrow(/Incomplete chain read/);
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
      legs: [],
    });
  });
});

describe("chain read completeness", () => {
  it("throws instead of reporting zero activity when a transaction cannot be read", async () => {
    const market = { publicKey: { toBase58: () => "MarketPda" } };
    const client = {
      programId: {} as never,
      collateralMint: { toBase58: () => "mint" },
      connection: {
        getSignaturesForAddress: async () => [{ signature: "sig1" }, { signature: "sig2" }],
        getParsedTransaction: async (signature: string) => {
          if (signature === "sig2") throw new Error("429");
          return {
            transaction: { message: { accountKeys: [{ pubkey: { toBase58: () => "TraderA" } }], instructions: [] } },
            meta: { err: null, preTokenBalances: [], postTokenBalances: [] },
            blockTime: 1,
          };
        },
      },
    };
    await expect(fetchMarketTransactions(client as never, market.publicKey as never)).rejects.toThrow(/Incomplete chain read/);
  });
});

describe("trade tape", () => {
  it("reads the direction and size of each swap instruction", () => {
    const mint = "MockUsdc11111111111111111111111111111111";
    const transaction = {
      transaction: {
        message: {
          accountKeys: [{ pubkey: { toBase58: () => "TraderA" } }],
          instructions: [
            { programId: { equals: () => true }, data: "swap1" },
            { programId: { equals: () => true }, data: "swap2" },
          ],
        },
      },
      meta: {
        err: null,
        preTokenBalances: [{ accountIndex: 1, mint, owner: "TraderA", uiTokenAmount: { amount: "10000000" } }],
        postTokenBalances: [{ accountIndex: 1, mint, owner: "TraderA", uiTokenAmount: { amount: "7000000" } }],
      },
      blockTime: 1_700_000_000,
    };
    const extracted = extractSwapActivity(transaction as never, {
      programId: {} as never,
      usdcMint: mint,
      decodeInstruction: (data) => data === "swap1"
        ? { name: "swap", data: { direction: { usdcToNo: {} }, amountIn: { toString: () => "1000000" } } }
        : { name: "swap", data: { direction: { noToUsdc: {} }, amountIn: "1000000" } },
    });
    expect(extracted.legs).toEqual([
      { direction: "usdcToNo", amountInRaw: 1_000_000 },
      { direction: "noToUsdc", amountInRaw: 1_000_000 },
    ]);
  });

  it("labels each trade leg in human terms and keeps the newest first", () => {
    const trades = summarizeTrades([
      { feePayer: "TraderA", failed: false, swaps: 1, usdcDeltaRaw: 1_000_000, blockTime: 1_000, legs: [{ direction: "usdcToYes", amountInRaw: 1_000_000 }] },
      { feePayer: "TraderB", failed: false, swaps: 1, usdcDeltaRaw: 500_000, blockTime: 2_000, legs: [{ direction: "yesToUsdc", amountInRaw: 500_000 }] },
    ]);
    expect(trades).toHaveLength(2);
    expect(trades[0].at).toBe(new Date(2_000 * 1000).toISOString());
    expect(trades[0].label).toBe("YES → mUSDC");
    expect(trades[0].size).toBeCloseTo(0.5, 6);
    expect(trades[1].label).toBe("mUSDC → YES");
    expect(trades[1].size).toBeCloseTo(1, 6);
  });

  it("never lists failed trades", () => {
    const trades = summarizeTrades([
      { feePayer: "TraderA", failed: true, swaps: 1, usdcDeltaRaw: 1_000_000, blockTime: 1_000, legs: [{ direction: "usdcToYes", amountInRaw: 1_000_000 }] },
    ]);
    expect(trades).toHaveLength(0);
  });
});
