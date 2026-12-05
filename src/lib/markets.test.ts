import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BN } = require("@anchor-lang/core") as typeof import("@anchor-lang/core");
import { Keypair } from "@solana/web3.js";
import type { MarketAccount } from "@pm-amm/sdk";
import { describe, expect, it, vi } from "vitest";
import bs58 from "bs58";
import { fetchDeadlineMarkets, toDeadlineMarket } from "./markets";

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
});
