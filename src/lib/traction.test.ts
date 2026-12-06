import { describe, expect, it } from "vitest";
import { summarizeTraction } from "./traction";
import type { ActivityTransaction } from "./activity";

const creator = "ProjectWallet11111111111111111111111111111";

function tx(overrides: Partial<ActivityTransaction>): ActivityTransaction {
  return { feePayer: "TraderA", failed: false, swaps: 1, usdcDeltaRaw: 1_000_000, blockTime: 1, legs: [], ...overrides };
}

describe("traction summary", () => {
  it("counts third-party wallets and keeps the project's own trades separate", () => {
    const summary = summarizeTraction([
      {
        creatorWallet: creator,
        transactions: [
          tx({ feePayer: "TraderA" }),
          tx({ feePayer: "TraderB", usdcDeltaRaw: 2_000_000 }),
          tx({ feePayer: creator, usdcDeltaRaw: 5_000_000 }),
        ],
      },
    ]);
    expect(summary.thirdPartyWallets).toBe(2);
    expect(summary.thirdPartySwaps).toBe(2);
    expect(summary.thirdPartyVolumeUsdc).toBe(3);
    expect(summary.thirdPartySwapFeesUsdc).toBeCloseTo(0.06, 6);
    expect(summary.thirdPartyCreatorFeesUsdc).toBeCloseTo(0.03, 6);
    expect(summary.projectSwaps).toBe(1);
    expect(summary.projectVolumeUsdc).toBe(5);
    expect(summary.projectSwapFeesUsdc).toBeCloseTo(0.1, 6);
    expect(summary.totalSwaps).toBe(3);
  });

  it("never counts failed transactions or swaps without a USDC leg", () => {
    const summary = summarizeTraction([
      {
        creatorWallet: creator,
        transactions: [
          tx({ feePayer: "TraderA", failed: true, usdcDeltaRaw: 9_000_000 }),
          tx({ feePayer: "TraderB", swaps: 0, usdcDeltaRaw: 4_000_000 }),
        ],
      },
    ]);
    expect(summary.thirdPartyWallets).toBe(0);
    expect(summary.thirdPartySwaps).toBe(0);
    expect(summary.thirdPartyVolumeUsdc).toBe(0);
    expect(summary.totalSwaps).toBe(0);
  });

  it("counts a wallet once across markets but adds up each market's volume", () => {
    const summary = summarizeTraction([
      { creatorWallet: creator, transactions: [tx({ feePayer: "TraderA", usdcDeltaRaw: 1_000_000 })] },
      { creatorWallet: creator, transactions: [tx({ feePayer: "TraderA", usdcDeltaRaw: 3_000_000 })] },
    ]);
    expect(summary.thirdPartyWallets).toBe(1);
    expect(summary.thirdPartySwaps).toBe(2);
    expect(summary.thirdPartyVolumeUsdc).toBe(4);
  });
});
