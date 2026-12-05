import { expectedDailyLvr, expectedTerminalWealth, poolValue, simulateLpDeposit } from "@pm-amm/sdk/math";

const USDC_DECIMALS = 6;

export interface LpPositionSnapshot {
  /** LP shares in raw 6-decimal units (I80F48 value, already converted). */
  sharesRaw: number;
  collateralDepositedRaw: number;
  excessYesRaw: number;
  excessNoRaw: number;
}

export interface LpInputs {
  /** Current YES price from the pm-AMM. */
  price: number;
  /** Effective liquidity in raw 6-decimal units. */
  lEff: number;
  /** L_0 in raw 6-decimal units. */
  lZero: number;
  /** Total LP shares in raw 6-decimal units. */
  totalSharesRaw: number;
  endTs: number;
  now: number;
  position: LpPositionSnapshot | null;
  /** Human-unit deposit amount the user typed. */
  amountHuman: number;
}

export interface LpView {
  remainingSecs: number;
  poolValueUsdc: number;
  expectedDailyLvrUsdc: number;
  totalShares: number;
  myShares: number;
  depositedUsdc: number;
  pendingResidualsUsdc: number;
  myPoolSharePct: number;
  simulatedShares: number;
  simulatedPoolSharePct: number;
  expectedAtExpiryUsdc: number;
}

export function buildLpView(inputs: LpInputs): LpView {
  const remaining = Math.max(inputs.endTs - inputs.now, 0);
  const position = inputs.position;
  const totalSharesRaw = inputs.totalSharesRaw;
  const mySharesRaw = position?.sharesRaw ?? 0;
  const depositedRaw = position?.collateralDepositedRaw ?? 0;
  const residualsRaw = (position?.excessYesRaw ?? 0) + (position?.excessNoRaw ?? 0);
  const amountHuman = inputs.amountHuman > 0 ? inputs.amountHuman : 0;

  const simulation = amountHuman > 0 && totalSharesRaw > 0 && inputs.lEff > 0
    ? simulateLpDeposit(
      amountHuman * 10 ** USDC_DECIMALS,
      inputs.price,
      inputs.lEff,
      totalSharesRaw,
      remaining,
      inputs.lZero,
    )
    : null;

  return {
    remainingSecs: remaining,
    poolValueUsdc: poolValue(inputs.price, inputs.lEff) / 10 ** USDC_DECIMALS,
    expectedDailyLvrUsdc: expectedDailyLvr(inputs.price, inputs.lEff, remaining) / 10 ** USDC_DECIMALS,
    totalShares: totalSharesRaw / 10 ** USDC_DECIMALS,
    myShares: mySharesRaw / 10 ** USDC_DECIMALS,
    depositedUsdc: depositedRaw / 10 ** USDC_DECIMALS,
    pendingResidualsUsdc: residualsRaw / 10 ** USDC_DECIMALS,
    myPoolSharePct: totalSharesRaw > 0 ? mySharesRaw / totalSharesRaw * 100 : 0,
    simulatedShares: simulation ? simulation.newShares / 10 ** USDC_DECIMALS : 0,
    simulatedPoolSharePct: simulation?.poolSharePct ?? 0,
    expectedAtExpiryUsdc: amountHuman > 0
      ? expectedTerminalWealth(amountHuman * 10 ** USDC_DECIMALS) / 10 ** USDC_DECIMALS
      : 0,
  };
}
