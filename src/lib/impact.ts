/**
 * What a trade costs you in THIS pool, right now.
 *
 * The pm-AMM's price impact is the number a trader actually cares about, and
 * it is computable from the market account: the same curve the program uses
 * (`src/lib/pm-amm-helpers.ts`), the same 2% fee, the same reserves rescaled
 * to `now`.
 *
 * We quote the realised average price (what you actually pay per token) and
 * the price the pool lands on afterwards, so the cost of size is visible
 * before you click.
 */
import type { MarketAccount } from "@pm-amm/sdk";
import { capitalPhi } from "@pm-amm/sdk/math";
import { marketState, quoteSwap, type MarketState } from "./pm-amm-helpers";

export interface ImpactRow {
  /** Trade size in mUSDC. */
  sizeUsdc: number;
  /** Outcome tokens received (raw 6-dp units). */
  outRaw: number;
  /** Average price paid per token (1 / tokens-per-mUSDC). */
  avgPrice: number;
  /** The pool's price after the trade. */
  priceAfter: number;
  /** Fee charged, in mUSDC. */
  feeUsdc: number;
}

/** The pool's price after a buy of YES, from the curve the program uses. */
export function priceAfterBuy(state: MarketState, outRaw: number, netIn: number): number {
  const xNew = state.x - (outRaw - netIn);
  const yNew = state.y + netIn;
  if (xNew <= 0 || state.lEff <= 0) return state.price;
  return capitalPhi((yNew - xNew) / state.lEff);
}

/** Price-impact table for buying YES, in mUSDC. */
export function priceImpactTable(
  market: MarketAccount,
  sizes = [1, 5, 25, 100],
  now = Math.floor(Date.now() / 1000),
): { rows: ImpactRow[]; price: number; poolUsdc: number } {
  const state = marketState(market, now);
  const rows: ImpactRow[] = [];
  for (const size of sizes) {
    const amountIn = size * 1e6;
    let quote;
    try {
      quote = quoteSwap(market, "usdcToYes", amountIn, now);
    } catch {
      continue; // resolved or expired: no trades to quote
    }
    const netIn = amountIn - quote.fee;
    rows.push({
      sizeUsdc: size,
      outRaw: quote.out,
      avgPrice: amountIn > 0 ? amountIn / quote.out : 0,
      priceAfter: priceAfterBuy(state, quote.out, netIn),
      feeUsdc: quote.fee / 1e6,
    });
  }
  return { rows, price: state.price, poolUsdc: state.lEff / 1e6 };
}
