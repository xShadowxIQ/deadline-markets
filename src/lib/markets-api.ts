export interface ApiMarketActivity {
  swaps: number;
  traders: number;
  volumeUsdc: number;
  swapFeesUsdc: number;
}

export interface ApiMarket {
  id: string;
  pda: string;
  /** The resolution rule carried on-chain, e.g. "deadline:owner/repo#12". */
  name: string;
  issue: { owner: string; repo: string; number: number; url: string };
  endTs: number;
  deadline: string;
  yesPrice: number;
  resolved: boolean;
  winner: "yes" | "no" | null;
  creator: string;
  appUrl: string;
  solscanUrl: string;
  activity: ApiMarketActivity | null;
}

export interface MarketsApiDocument {
  generatedAt: string;
  network: string;
  programId: string;
  collateralMint: string;
  count: number;
  markets: ApiMarket[];
}

/** Serializes the live board into a stable, public JSON document. */
export function buildMarketsApi(
  markets: ApiMarket[],
  meta: { generatedAt: string; network: string; programId: string; collateralMint: string; appOrigin: string },
): MarketsApiDocument {
  const sorted = [...markets].sort((a, b) => (a.endTs === b.endTs ? a.id.localeCompare(b.id) : a.endTs - b.endTs));
  return {
    generatedAt: meta.generatedAt,
    network: meta.network,
    programId: meta.programId,
    collateralMint: meta.collateralMint,
    count: sorted.length,
    markets: sorted.map((market) => ({
      ...market,
      appUrl: `${meta.appOrigin}/#/market/${market.id}`,
    })),
  };
}
