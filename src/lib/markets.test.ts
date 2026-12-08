import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BN } = require("@anchor-lang/core") as typeof import("@anchor-lang/core");
import { Keypair } from "@solana/web3.js";
import type { MarketAccount } from "@pm-amm/sdk";
import { describe, expect, it, vi } from "vitest";
import bs58 from "bs58";
import {
  MARKET_CACHE_KEY,
  MARKET_CACHE_TTL_MS,
  fetchDeadlineMarkets,
  readCachedMarketPdas,
  toDeadlineMarket,
  fetchPublishedMarketPdas,
  parsePublishedMarketPdas,
  writeCachedMarketPdas,
} from "./markets";

function account(name: string): MarketAccount {
  const encoded = Array(64).fill(0);
  encoded.splice(0, name.length, ...new TextEncoder().encode(name));
  const key = () => Keypair.generate().publicKey;
  return {
    authority: key(), marketId: new BN(42), collateralMint: key(), yesMint: key(), noMint: key(),
    vault: key(), startTs: new BN(1000), endTs: new BN(2000), lZero: new BN(0),
    reserveYes: new BN(0), reserveNo: new BN(0), lastAccrualTs: new BN(1000),
    cumYesPerShare: new BN(0), cumNoPerShare: new BN(0), totalYesDistributed: new BN(0),
    totalNoDistributed: new BN(0), totalLpShares: new BN(0), resolved: false,
    winningSide: 0, bump: 255, name: encoded, initialPriceBps: 5000, group: key(),
    unclaimedExcessYes: new BN(0), unclaimedExcessNo: new BN(0),
  };
}

describe("on-chain Deadline market decoding", () => {
  it("keeps the public GitHub rule and live market state together", () => {
    const pda = Keypair.generate().publicKey;
    const market = toDeadlineMarket(pda, account("deadline:acme/rocket#7"), 1500);
    expect(market?.id).toBe("42");
    expect(market?.issue).toEqual({ owner: "acme", repo: "rocket", number: 7 });
    expect(market?.state.price).toBe(0.5);
    expect(market?.state.secondsLeft).toBe(500);
  });

  it("does not claim unrelated pm-AMM markets", () => {
    expect(toDeadlineMarket(Keypair.generate().publicKey, account("BTC above $200k"), 1500)).toBeNull();
  });

  it("filters Deadline markets at the RPC instead of downloading every market", async () => {
    const all = vi.fn().mockResolvedValue([]);
    const client = { program: { account: { market: { all } } } };
    await fetchDeadlineMarkets(client as never);
    expect(all).toHaveBeenCalledWith([
      { dataSize: 443 },
      { memcmp: { offset: 315, bytes: bs58.encode(new TextEncoder().encode("deadline:")) } },
    ]);
  });

  it("reads known markets in one batched request instead of scanning the program", async () => {
    const pda = Keypair.generate().publicKey;
    const all = vi.fn().mockResolvedValue([]);
    const fetchMultiple = vi.fn().mockResolvedValue([account("deadline:acme/rocket#7")]);
    const client = { program: { account: { market: { all, fetchMultiple } } } };
    const markets = await fetchDeadlineMarkets(client as never, [pda.toBase58()]);
    expect(all).not.toHaveBeenCalled();
    expect(fetchMultiple).toHaveBeenCalledTimes(1);
    expect(fetchMultiple.mock.calls[0][0]).toHaveLength(1);
    expect(markets[0]?.issue).toEqual({ owner: "acme", repo: "rocket", number: 7 });
  });

  it("lets a throttled batched read through so the caller can retry", async () => {
    const pda = Keypair.generate().publicKey;
    const all = vi.fn().mockResolvedValue([]);
    const fetchMultiple = vi.fn().mockRejectedValue(new Error("429 Connection rate limits exceeded"));
    const client = { program: { account: { market: { all, fetchMultiple } } } };
    await expect(fetchDeadlineMarkets(client as never, [pda.toBase58()])).rejects.toThrow("429");
    expect(all).not.toHaveBeenCalled();
  });

  it("falls back to the full scan when a batched read comes back partial", async () => {
    // Anchor returns null for an account it could not decode; a partial read
    // must not be shown as a complete board.
    const pda = Keypair.generate().publicKey;
    const all = vi.fn().mockResolvedValue([]);
    const fetchMultiple = vi.fn().mockResolvedValue([null]);
    const client = { program: { account: { market: { all, fetchMultiple } } } };
    const result = await fetchDeadlineMarkets(client as never, [pda.toBase58()]);
    expect(all).toHaveBeenCalled();
    expect(result).toEqual([]);
  });

  it("falls back to the program-wide scan when the batched read fails", async () => {
    const pda = Keypair.generate().publicKey;
    const all = vi.fn().mockResolvedValue([]);
    const fetchMultiple = vi.fn().mockRejectedValue(new Error("Invalid public key"));
    const client = { program: { account: { market: { all, fetchMultiple } } } };
    await fetchDeadlineMarkets(client as never, [pda.toBase58()]);
    expect(all).toHaveBeenCalled();
  });

  it("falls back to the full scan when the batched read returns nothing", async () => {
    const pda = Keypair.generate().publicKey;
    const all = vi.fn().mockResolvedValue([]);
    const fetchMultiple = vi.fn().mockResolvedValue([null]);
    const client = { program: { account: { market: { all, fetchMultiple } } } };
    await fetchDeadlineMarkets(client as never, [pda.toBase58()]);
    expect(all).toHaveBeenCalled();
  });
});

describe("published market index", () => {
  it("reads the PDAs from the published JSON document", () => {
    const pdas = parsePublishedMarketPdas({
      count: 2,
      markets: [{ pda: "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf" }, { pda: "EUwWTh6xj8CwhRZ643BQaiTvFDxtJDZHdfWzjufTX4jS" }],
    });
    expect(pdas).toHaveLength(2);
  });

  it("requests the index relative to the app base, not the domain root", async () => {
    const calls: string[] = [];
    const fetcher = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return { ok: true, json: async () => ({ markets: [{ pda: "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf" }] }) } as Response;
    }) as unknown as (input: RequestInfo | URL) => Promise<Response>;
    const pdas = await fetchPublishedMarketPdas(fetcher, "/deadline-markets/");
    expect(calls[0]).toBe("/deadline-markets/markets.json");
    expect(pdas).toHaveLength(1);
  });

  it("returns null for a broken or empty index", () => {
    expect(parsePublishedMarketPdas(null)).toBeNull();
    expect(parsePublishedMarketPdas({})).toBeNull();
    expect(parsePublishedMarketPdas({ markets: [] })).toBeNull();
    expect(parsePublishedMarketPdas({ markets: [{ pda: "short" }] })).toBeNull();
  });
});

describe("market discovery cache", () => {
  function fakeStorage(initial: Record<string, string> = {}) {
    const store = new Map(Object.entries(initial));
    return {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
    };
  }

  it("returns the cached PDAs inside the TTL", () => {
    const storage = fakeStorage();
    writeCachedMarketPdas(["pdaA", "pdaB"], storage, 1_000);
    expect(readCachedMarketPdas(storage, 11_000)).toEqual(["pdaA", "pdaB"]);
  });

  it("ignores a stale cache", () => {
    const storage = fakeStorage();
    writeCachedMarketPdas(["pdaA"], storage, 1_000);
    expect(readCachedMarketPdas(storage, 1_000 + MARKET_CACHE_TTL_MS + 1_000)).toBeNull();
    // ...and keeps it until the TTL passes.
    expect(readCachedMarketPdas(storage, 1_000 + MARKET_CACHE_TTL_MS - 1_000)).toEqual(["pdaA"]);
  });

  it("returns null when nothing is cached or the payload is broken", () => {
    expect(readCachedMarketPdas(fakeStorage())).toBeNull();
    expect(readCachedMarketPdas(fakeStorage({ [MARKET_CACHE_KEY]: "not json" }))).toBeNull();
    expect(readCachedMarketPdas(fakeStorage({ [MARKET_CACHE_KEY]: JSON.stringify({ discoveredAt: "soon", pdas: [] }) }))).toBeNull();
  });

  it("survives a storage that refuses to write, and works without storage", () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(() => writeCachedMarketPdas(["pdaA"], broken)).not.toThrow();
    expect(readCachedMarketPdas(undefined)).toBeNull();
    expect(() => writeCachedMarketPdas(["pdaA"], undefined)).not.toThrow();
  });
});
