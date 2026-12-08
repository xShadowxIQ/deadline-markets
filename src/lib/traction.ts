import type { ActivityTransaction } from "./activity";
import { SWAP_FEE_RATE } from "./activity";
import ourWalletFile from "../../artifacts/our-wallets.json";
import auditedTractionFile from "../../artifacts/traction.json";

/**
 * Wallets WE caused to exist. They are ours, so their trades never count as
 * third-party traction - the same rule the repo report applies, from the same
 * committed list, so the live panel and the published audit cannot disagree.
 */
export const OUR_WALLETS: ReadonlySet<string> = new Set(
  (ourWalletFile.wallets || []).map((entry: { address: string }) => entry.address),
);

export interface MarketTractionInput {
  /** The market creator's wallet — its own trades are excluded from third-party counts. */
  creatorWallet: string;
  transactions: ActivityTransaction[];
}

export interface TractionSummary {
  thirdPartyWallets: number;
  thirdPartySwaps: number;
  thirdPartyVolumeUsdc: number;
  thirdPartySwapFeesUsdc: number;
  thirdPartyCreatorFeesUsdc: number;
  projectSwaps: number;
  projectVolumeUsdc: number;
  projectSwapFeesUsdc: number;
  totalSwaps: number;
}

const USDC_DECIMALS = 6;

/** The audited report published alongside the app (public/traction.json). */
export interface PublishedTraction {
  generatedAt: string;
  thirdPartySwapCount: number;
  uniqueThirdPartyWallets: number;
  projectWalletSwapCount: number;
  pmAmmMetrics?: {
    thirdPartyVolumeUsdc?: number;
    thirdPartySwapFeesUsdc?: number;
    thirdPartyCreatorFeesUsdc?: number;
    projectVolumeUsdc?: number;
    projectSwapFeesUsdc?: number;
  };
}

/**
 * The audited reading, embedded at build time. It is our own published
 * artifact, so the panel can show a number instantly - even while the
 * browser's connections are busy with the chain.
 */
export const AUDITED_TRACTION = auditedTractionFile as unknown as PublishedTraction;

/** Reads the published audit. Returns null when it is unavailable. */
export async function fetchPublishedTraction(
  fetcher: (input: RequestInfo | URL) => Promise<Response> = fetch,
  basePath: string = import.meta.env.BASE_URL,
): Promise<PublishedTraction | null> {
  try {
    const response = await fetcher(`${basePath.replace(/\/$/, "")}/traction.json`);
    if (!response.ok) return null;
    const payload = await response.json() as PublishedTraction;
    // Validate every field we render: a partial audit must not turn missing
    // metrics into zeros that look like real numbers.
    if (typeof payload?.thirdPartySwapCount !== "number") return null;
    if (typeof payload?.uniqueThirdPartyWallets !== "number") return null;
    if (typeof payload?.projectWalletSwapCount !== "number") return null;
    const metrics = payload?.pmAmmMetrics;
    if (!metrics) return null;
    for (const key of ["thirdPartyVolumeUsdc", "thirdPartySwapFeesUsdc", "thirdPartyCreatorFeesUsdc", "projectVolumeUsdc", "projectSwapFeesUsdc"] as const) {
      if (typeof metrics[key] !== "number") return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/** Converts the published audit into the same shape the live read produces. */
export function publishedTractionToSummary(published: PublishedTraction): TractionSummary {
  return {
    thirdPartyWallets: published.uniqueThirdPartyWallets,
    thirdPartySwaps: published.thirdPartySwapCount,
    thirdPartyVolumeUsdc: published.pmAmmMetrics?.thirdPartyVolumeUsdc ?? 0,
    thirdPartySwapFeesUsdc: published.pmAmmMetrics?.thirdPartySwapFeesUsdc ?? 0,
    thirdPartyCreatorFeesUsdc: published.pmAmmMetrics?.thirdPartyCreatorFeesUsdc ?? 0,
    projectSwaps: published.projectWalletSwapCount,
    projectVolumeUsdc: published.pmAmmMetrics?.projectVolumeUsdc ?? 0,
    projectSwapFeesUsdc: published.pmAmmMetrics?.projectSwapFeesUsdc ?? 0,
    totalSwaps: published.thirdPartySwapCount + published.projectWalletSwapCount,
  };
}

/**
 * Counts third-party trading only: successful swap instructions from wallets
 * that are not the market creator, with the project's own trades reported
 * separately instead of hidden. Same rule as the repo's traction report, so
 * the product and the audit cannot disagree.
 */
export function summarizeTraction(markets: MarketTractionInput[]): TractionSummary {
  const thirdPartyWallets = new Set<string>();
  let thirdPartySwaps = 0;
  let thirdPartyVolumeRaw = 0;
  let projectSwaps = 0;
  let projectVolumeRaw = 0;

  const seen = new Set<string>();
  for (const market of markets) {
    for (const transaction of market.transactions) {
      // A swap with no USDC leg moved no money: it is not traction.
      if (transaction.failed || transaction.swaps <= 0 || transaction.usdcDeltaRaw === 0) continue;
      // One transaction can touch two of our markets; count it once.
      if (transaction.signature) {
        if (seen.has(transaction.signature)) continue;
        seen.add(transaction.signature);
      }
      // Ours means the market creator OR a wallet we caused to exist.
      const isProject = transaction.feePayer === market.creatorWallet
        || OUR_WALLETS.has(transaction.feePayer);
      if (isProject) {
        projectSwaps += transaction.swaps;
        projectVolumeRaw += transaction.usdcDeltaRaw;
      } else {
        thirdPartySwaps += transaction.swaps;
        thirdPartyVolumeRaw += transaction.usdcDeltaRaw;
        thirdPartyWallets.add(transaction.feePayer);
      }
    }
  }

  const thirdPartyVolumeUsdc = Number((thirdPartyVolumeRaw / 10 ** USDC_DECIMALS).toFixed(6));
  const projectVolumeUsdc = Number((projectVolumeRaw / 10 ** USDC_DECIMALS).toFixed(6));
  const thirdPartyFees = Number((thirdPartyVolumeUsdc * SWAP_FEE_RATE).toFixed(6));
  const projectFees = Number((projectVolumeUsdc * SWAP_FEE_RATE).toFixed(6));
  return {
    thirdPartyWallets: thirdPartyWallets.size,
    thirdPartySwaps,
    thirdPartyVolumeUsdc,
    thirdPartySwapFeesUsdc: thirdPartyFees,
    thirdPartyCreatorFeesUsdc: Number((thirdPartyFees / 2).toFixed(6)),
    projectSwaps,
    projectVolumeUsdc,
    projectSwapFeesUsdc: projectFees,
    totalSwaps: thirdPartySwaps + projectSwaps,
  };
}
