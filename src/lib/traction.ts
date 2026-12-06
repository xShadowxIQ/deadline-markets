import type { ActivityTransaction } from "./activity";
import { SWAP_FEE_RATE } from "./activity";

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

  for (const market of markets) {
    for (const transaction of market.transactions) {
      if (transaction.failed || transaction.swaps <= 0) continue;
      const isProject = transaction.feePayer === market.creatorWallet;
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
