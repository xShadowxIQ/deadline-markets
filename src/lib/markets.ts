import { decodeName } from "@pm-amm/sdk";
import type { MarketAccount, PmAmmClient } from "@pm-amm/sdk";
import { PublicKey } from "@solana/web3.js";
import type { ApiMarket } from "./markets-api";
import { parseMarketName } from "./github";
import type { IssueRef } from "./github";
import { marketState } from "./pm-amm-helpers";
import type { MarketState } from "./pm-amm-helpers";
import bs58 from "bs58";

// Verified against live devnet accounts for PREDICT program
// GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y, @pm-amm/sdk 0.2.0,
// and sparkfun-labs/pm-amm source commit d5b407b6dbb83272e7dcd5b767270d5fd64786f1.
// Those accounts are 443 bytes with `name` at byte 315. Re-verify the deployed
// account layout before changing the program or SDK revision.
const MARKET_NAME_OFFSET = 315;
const MARKET_NAME_PREFIX = bs58.encode(new TextEncoder().encode("deadline:"));

/**
 * Discovering our markets means asking the RPC to scan every account of the
 * PREDICT program. On a busy public endpoint that scan can take a minute, so
 * the PDAs are cached briefly: a returning visitor renders the board from
 * light per-PDA reads while a full scan refreshes the cache in the background.
 */
export const MARKET_CACHE_KEY = "deadline-market-pdas-v1";
// The cache is rewritten every 5 minutes by the poll, so a shorter TTL
// would only trigger extra full program scans against the public RPC.
export const MARKET_CACHE_TTL_MS = 300_000;

interface CachedPdas {
  discoveredAt: number;
  pdas: string[];
}

export function readCachedMarketPdas(
  storage: Pick<Storage, "getItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage,
  now = Date.now(),
): string[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(MARKET_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPdas;
    if (!parsed || !Array.isArray(parsed.pdas) || typeof parsed.discoveredAt !== "number") return null;
    if (now - parsed.discoveredAt > MARKET_CACHE_TTL_MS) return null;
    return parsed.pdas.filter((entry) => typeof entry === "string");
  } catch {
    return null;
  }
}

export function writeCachedMarketPdas(
  pdas: string[],
  storage: Pick<Storage, "setItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage,
  now = Date.now(),
): void {
  if (!storage) return;
  try {
    storage.setItem(MARKET_CACHE_KEY, JSON.stringify({ discoveredAt: now, pdas }));
  } catch {
    // A full disk or private-mode failure must never break the board.
  }
}

type Fetcher = (input: RequestInfo | URL) => Promise<Response>;

interface MarketAccountResult {
  publicKey: PublicKey;
  account: MarketAccount;
}

interface MarketAccountNamespace {
  market: {
    all(filters: (
      { dataSize: number } | { memcmp: { offset: number; bytes: string } }
    )[]): Promise<MarketAccountResult[]>;
    /** Anchor's batched account read: one RPC request for many accounts. */
    fetchMultiple(pdas: PublicKey[]): Promise<(MarketAccount | null)[]>;
  };
}

/**
 * Everything the board needs about a market, without the on-chain account.
 * The board can therefore render from our published JSON index even when the
 * public RPC is busy; live chain reads upgrade it in place.
 */
export interface MarketSummary {
  id: string;
  pda: string;
  issue: IssueRef & { url?: string };
  endTs: number;
  price: number;
  resolved: boolean;
  winner: "yes" | "no" | null;
  expired: boolean;
  secondsLeft: number;
  stale: boolean;
}

export function toSummary(market: DeadlineMarket): MarketSummary {
  return {
    id: market.id,
    pda: market.pda.toBase58(),
    issue: market.issue,
    endTs: market.endTs,
    price: market.state.price,
    resolved: market.state.resolved,
    winner: market.state.winner,
    expired: market.state.expired,
    secondsLeft: market.state.secondsLeft,
    stale: false,
  };
}

/** Builds a board summary from the published JSON index. */
export function summaryFromApi(
  entry: { id: string; pda: string; issue: IssueRef; endTs: number; yesPrice: number; resolved: boolean; winner: "yes" | "no" | null },
  now: number = Math.floor(Date.now() / 1000),
): MarketSummary {
  const secondsLeft = Math.max(0, entry.endTs - now);
  return {
    id: entry.id,
    pda: entry.pda,
    issue: entry.issue,
    endTs: entry.endTs,
    price: entry.yesPrice,
    resolved: entry.resolved,
    winner: entry.winner,
    expired: secondsLeft === 0,
    secondsLeft,
    stale: true,
  };
}

export interface DeadlineMarket {
  pda: PublicKey;
  id: string;
  issue: IssueRef;
  account: MarketAccount;
  state: MarketState;
  authority: string;
  startTs: number;
  endTs: number;
}

export function toDeadlineMarket(
  pda: PublicKey,
  account: MarketAccount,
  now = Math.floor(Date.now() / 1000),
): DeadlineMarket | null {
  const issue = parseMarketName(decodeName(account.name));
  if (!issue) return null;
  return {
    pda,
    id: account.marketId.toString(),
    issue,
    account,
    state: marketState(account, now),
    authority: account.authority.toBase58(),
    startTs: account.startTs.toNumber(),
    endTs: account.endTs.toNumber(),
  };
}

/**
 * Our own published index of Deadline markets (served at /markets.json).
 * Reading this static file and then fetching each account by PDA avoids the
 * program-wide scan entirely, which is what makes a cold load fast on a busy
 * public RPC. Returns null when the index is unavailable or unusable.
 */
export function parsePublishedMarketPdas(payload: unknown): string[] | null {
  if (!payload || typeof payload !== "object") return null;
  const markets = (payload as { markets?: unknown }).markets;
  if (!Array.isArray(markets)) return null;
  const pdas = markets
    .map((market) => (market && typeof market === "object" ? (market as { pda?: unknown }).pda : null))
    .filter((pda): pda is string => typeof pda === "string" && pda.length > 20);
  return pdas.length > 0 ? pdas : null;
}

/** Reads the published index into board summaries. */
export async function fetchPublishedSummaries(
  fetcher: Fetcher = fetch,
  basePath: string = import.meta.env.BASE_URL,
): Promise<MarketSummary[]> {
  try {
    const response = await fetcher(`${basePath.replace(/\/$/, "")}/markets.json`);
    if (!response.ok) return [];
    const payload = await response.json() as { markets?: ApiMarket[] };
    if (!Array.isArray(payload.markets)) return [];
    return payload.markets
      .map((entry) => summaryFromApi(entry))
      .filter((summary): summary is MarketSummary => summary !== null);
  } catch {
    return [];
  }
}

export async function fetchPublishedMarketPdas(
  fetcher: Fetcher = fetch,
  basePath: string = import.meta.env.BASE_URL,
): Promise<string[] | null> {
  try {
    // Relative to the app base: the project site lives under /deadline-markets/,
    // so an origin-absolute path would 404.
    const response = await fetcher(`${basePath.replace(/\/$/, "")}/markets.json`);
    if (!response.ok) return null;
    return parsePublishedMarketPdas(await response.json());
  } catch {
    return null;
  }
}

export async function fetchDeadlineMarkets(
  client: PmAmmClient,
  knownPdas?: string[],
  options: { allowScan?: boolean } = {},
): Promise<DeadlineMarket[]> {
  if (knownPdas && knownPdas.length > 0) {
    // Light path: one batched account read for every known market. A single
    // request keeps us well inside the public RPC's request budget, which a
    // per-market read loop would not.
    const namespace = client.program.account as unknown as MarketAccountNamespace;
    const pdas = knownPdas.map((pda) => new PublicKey(pda));
    let accounts: (MarketAccount | null)[];
    try {
      accounts = await namespace.market.fetchMultiple(pdas);
    } catch (error) {
      // A throttled endpoint will not be helped by the heavier program scan:
      // let the caller retry with backoff. A permanent failure falls back.
      const message = String((error as Error)?.message ?? error);
      if (message.includes("429") || message.toLowerCase().includes("rate limit")) throw error;
      accounts = [];
    }
    const markets = accounts
      .map((account, index) => (account ? toDeadlineMarket(pdas[index], account) : null))
      .filter((market): market is DeadlineMarket => market !== null);
    // A PARTIAL read would silently shorten the board. Only trust it when
    // every known market came back; otherwise fall through to the full scan.
    const complete = markets.length === pdas.length;
    if (complete && markets.length > 0) return markets.sort((a, b) => b.startTs - a.startTs);
    // The first paint must not wait for a full program scan (12k accounts can
    // take minutes on a public endpoint). The background poll does the scan.
    if (options.allowScan === false) return [];
  }
  const namespace = client.program.account as unknown as MarketAccountNamespace;
  const accounts = await namespace.market.all([
    { dataSize: 443 },
    { memcmp: { offset: MARKET_NAME_OFFSET, bytes: MARKET_NAME_PREFIX } },
  ]);
  return accounts
    .map(({ publicKey, account }) => toDeadlineMarket(publicKey, account))
    .filter((market): market is DeadlineMarket => market !== null)
    .sort((a, b) => b.startTs - a.startTs);
}
