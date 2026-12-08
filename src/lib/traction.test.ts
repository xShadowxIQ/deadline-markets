import { describe, expect, it } from "vitest";
import { fetchPublishedTraction, publishedTractionToSummary } from "./traction";
import { OUR_WALLETS, summarizeTraction } from "./traction";
import type { ActivityTransaction } from "./activity";

const creator = "ProjectWallet11111111111111111111111111111";

function tx(overrides: Partial<ActivityTransaction>): ActivityTransaction {
  return { feePayer: "TraderA", failed: false, swaps: 1, usdcDeltaRaw: 1_000_000, blockTime: 1, legs: [], ...overrides };
}

describe("published traction fallback", () => {
  it("reads the audited report published next to the app", async () => {
    const calls: string[] = [];
    const fetcher = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return {
        ok: true,
        json: async () => ({
          generatedAt: "2026-12-06T22:21:00.315Z",
          thirdPartySwapCount: 3,
          uniqueThirdPartyWallets: 2,
          projectWalletSwapCount: 5,
          pmAmmMetrics: { thirdPartyVolumeUsdc: 9.9, thirdPartySwapFeesUsdc: 0.198, thirdPartyCreatorFeesUsdc: 0.099, projectVolumeUsdc: 4.95, projectSwapFeesUsdc: 0.099 },
        }),
      } as Response;
    }) as unknown as (input: RequestInfo | URL) => Promise<Response>;

    const published = await fetchPublishedTraction(fetcher, "/deadline-markets/");
    expect(calls[0]).toBe("/deadline-markets/traction.json");
    expect(published?.thirdPartySwapCount).toBe(3);

    const summary = publishedTractionToSummary(published!);
    expect(summary.thirdPartyWallets).toBe(2);
    expect(summary.thirdPartySwaps).toBe(3);
    expect(summary.projectSwaps).toBe(5);
    expect(summary.projectVolumeUsdc).toBe(4.95);
  });

  it("rejects a partial audit instead of rendering missing metrics as zero", async () => {
    const fetcher = (async () => ({
      ok: true,
      json: async () => ({
        generatedAt: "2026-12-08T00:00:00.000Z",
        thirdPartySwapCount: 3,
        uniqueThirdPartyWallets: 2,
        projectWalletSwapCount: 5,
        pmAmmMetrics: { thirdPartyVolumeUsdc: 9.9 },
      }),
    }) as Response) as unknown as (input: RequestInfo | URL) => Promise<Response>;
    expect(await fetchPublishedTraction(fetcher, "/")).toBeNull();
  });

  it("returns null when the audit is unavailable", async () => {
    const fetcher = (async () => ({ ok: false, json: async () => ({}) }) as Response) as unknown as (input: RequestInfo | URL) => Promise<Response>;
    expect(await fetchPublishedTraction(fetcher, "/")).toBeNull();
  });
});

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

  it("never counts a wallet we caused to exist as third-party traction", () => {
    // The wallet in our committed list is ours, even on a market somebody
    // else created: the live panel and the published audit must agree.
    const ours = [...OUR_WALLETS][0];
    expect(ours).toBeTruthy();
    const summary = summarizeTraction([
      {
        creatorWallet: creator,
        transactions: [
          tx({ feePayer: ours, usdcDeltaRaw: 1_000_000 }),
          tx({ feePayer: "TraderA", usdcDeltaRaw: 2_000_000 }),
        ],
      },
    ]);
    expect(summary.thirdPartyWallets).toBe(1);
    expect(summary.thirdPartySwaps).toBe(1);
    expect(summary.thirdPartyVolumeUsdc).toBe(2);
    expect(summary.projectSwaps).toBe(1);
    expect(summary.projectVolumeUsdc).toBe(1);
  });

  it("counts a transaction once even when it touches two of our markets", () => {
    const shared = tx({ feePayer: "TraderA", usdcDeltaRaw: 1_000_000, signature: "sig-shared" });
    const summary = summarizeTraction([
      { creatorWallet: creator, transactions: [shared] },
      { creatorWallet: creator, transactions: [shared] },
    ]);
    expect(summary.thirdPartySwaps).toBe(1);
    expect(summary.thirdPartyWallets).toBe(1);
    expect(summary.thirdPartyVolumeUsdc).toBe(1);
    expect(summary.totalSwaps).toBe(1);
  });

  it("never counts failed transactions or swaps without a USDC leg", () => {
    const summary = summarizeTraction([
      {
        creatorWallet: creator,
        transactions: [
          tx({ feePayer: "TraderA", failed: true, usdcDeltaRaw: 9_000_000 }),
          tx({ feePayer: "TraderB", swaps: 0, usdcDeltaRaw: 4_000_000 }),
          // A decoded swap that moved no USDC (YES<->NO) is not traction.
          tx({ feePayer: "TraderC", swaps: 1, usdcDeltaRaw: 0 }),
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
