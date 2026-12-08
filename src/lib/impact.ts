/**
 * What a trade costs you in THIS pool, right now.
 *
 * The pm-AMM's price impact is the number a trader actually cares about, and
 * it is computable from the market account: the same curve the program uses
 * (`src/lib/pm-amm-helpers.ts`), the same 2% fee, the same reserves rescaled
 * to `now`.
 *
 * Two corrections are baked in here, both found by review:
 *   - "pool value" is the pool's VALUE (L_eff * phi(u)), not L_eff itself —
 *     L_eff is the liquidity parameter and overstates the money by ~2.5x at
 *     50/50. The LP panel on the same page uses poolValue(); we now agree.
 *   - the table follows the TRADE the visitor is looking at (buy/sell, YES/NO),
 *     because the pool moves in opposite directions for the two sides.
 */
import type { MarketAccount } from "@pm-amm/sdk";
import { capitalPhi, poolValue } from "@pm-amm/sdk/math";
import { marketState, quoteSwap, type MarketState } from "./pm-amm-helpers";

export type ImpactDirection = "usdcToYes" | "usdcToNo" | "yesToUsdc" | "noToUsdc";

export interface ImpactRow {
  /** Trade size in mUSDC (or outcome tokens for a sell). */
  sizeUsdc: number;
  /** What the size is denominated in: mUSDC for a buy, YES/NO for a sell. */
  sizeUnit: string;
  /** What the visitor receives, raw 6-dp units. */
  outRaw: number;
  /** Realised price per outcome token, in mUSDC. */
  avgPrice: number;
  /** The pool's price after the trade. */
  priceAfter: number;
  /** Fee charged, in mUSDC (sells pay it on the output). */
  feeUsdc: number;
  /** What the visitor receives. */
  unit: "YES" | "NO" | "mUSDC";
  /** Which side the average price is about: YES or NO. */
  avgSide: "YES" | "NO";
}

const Z_CLAMP = 5.9; // the program's clamp (pm_math.rs)

/** The pool's price after a buy of YES or NO. */
export function priceAfterBuy(state: MarketState, direction: ImpactDirection, outRaw: number, netIn: number): number {
  const { x, y, lEff: L } = state;
  const xNew = direction === "usdcToYes" ? x - (outRaw - netIn) : x + netIn;
  const yNew = direction === "usdcToYes" ? y + netIn : y - (outRaw - netIn);
  if (xNew <= 0 || yNew <= 0 || L <= 0) return state.price;
  return capitalPhi((yNew - xNew) / L);
}

/** The pool's price after a sell of YES or NO (pm_math.rs:554-573). */
export function priceAfterSell(state: MarketState, direction: ImpactDirection, deltaIn: number): number {
  const { x, y, lEff: L } = state;
  const raw = direction === "yesToUsdc" ? (y - x - deltaIn) / L : (y - x + deltaIn) / L;
  const z = Math.max(-Z_CLAMP, Math.min(Z_CLAMP, raw));
  return capitalPhi(z);
}

/** Price-impact table for one trade direction. */
export function priceImpactTable(
  market: MarketAccount,
  direction: ImpactDirection = "usdcToYes",
  sizes = [1, 5, 25, 100],
  now = Math.floor(Date.now() / 1000),
): { rows: ImpactRow[]; price: number; poolUsdc: number } {
  const state = marketState(market, now);
  const rows: ImpactRow[] = [];
  const isBuy = direction === "usdcToYes" || direction === "usdcToNo";
  const unit = direction === "usdcToYes" ? "YES" : direction === "usdcToNo" ? "NO" : "mUSDC";
  // The realised price is the price of the outcome token being traded: a YES
  // price for usdcToYes / yesToUsdc, a NO price for the NO side.
  const avgSide = direction === "usdcToYes" || direction === "yesToUsdc" ? "YES" : "NO";
  for (const size of sizes) {
    const amountIn = size * 1e6;
    let quote;
    try {
      quote = quoteSwap(market, direction, amountIn, now);
    } catch {
      continue; // resolved or expired: no trades to quote
    }
    const netIn = isBuy ? amountIn - quote.fee : amountIn;
    const priceAfter = isBuy
      ? priceAfterBuy(state, direction, quote.out, netIn)
      : priceAfterSell(state, direction, amountIn);
    rows.push({
      sizeUsdc: size,
      // A sell sells OUTCOME TOKENS; the size is in tokens, not mUSDC.
      // A sell sells OUTCOME TOKENS: the size is in YES/NO, not mUSDC.
      sizeUnit: isBuy ? "mUSDC" : avgSide,
      outRaw: quote.out,
      // A buy pays mUSDC per token; a sell receives mUSDC per token sold.
      avgPrice: isBuy ? amountIn / quote.out : quote.out / amountIn,
      priceAfter,
      feeUsdc: quote.fee / 1e6,
      unit,
      avgSide,
    });
  }
  return {
    rows,
    price: state.price,
    // The pool's VALUE, not L_eff (the LP panel shows the same number).
    poolUsdc: poolValue(state.price, state.lEff) / 1e6,
  };
}
