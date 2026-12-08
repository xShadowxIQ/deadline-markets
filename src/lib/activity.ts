import type { ParsedTransactionWithMeta, PublicKey } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import { mapWithConcurrency } from "./async";

/** Minimal, SDK-free view of one transaction for the activity summarizer. */
export interface ActivityTransaction {
  /** The transaction signature: the key that dedupes a tx seen on two markets. */
  signature?: string;
  feePayer: string;
  failed: boolean;
  swaps: number;
  usdcDeltaRaw: number;
  blockTime: number | null;
  /** One entry per swap instruction, in instruction order. */
  legs?: SwapLeg[];
}

export interface SwapLeg {
  /** pm-AMM swap direction, e.g. "usdcToYes". */
  direction: string;
  /** Input amount in raw token units (6 decimals). */
  amountInRaw: number;
}

export interface Trade {
  /** True when the wallet is ours (the creator or a wallet we caused to exist). */
  ours?: boolean;
  at: string;
  label: string;
  size: number;
  wallet: string;
}

export interface MarketActivity {
  swaps: number;
  /** Unique fee payers, excluding the market creator's own wallet. */
  traders: number;
  volumeUsdc: number;
  swapFeesUsdc: number;
  protocolFeesUsdc: number;
  creatorFeesUsdc: number;
  lastSwapAt: string | null;
}

const USDC_DECIMALS = 6;
/** How many recent market signatures to read. Kept small: each one is an RPC call. */
export const DEFAULT_SIGNATURE_LIMIT = 12;
/** PREDICT charges 2% on the USDC leg, split 50/50 protocol and market creator. */
export const SWAP_FEE_RATE = 0.02;

const DIRECTION_LABELS: Record<string, string> = {
  usdcToYes: "mUSDC → YES",
  usdcToNo: "mUSDC → NO",
  yesToUsdc: "YES → mUSDC",
  noToUsdc: "NO → mUSDC",
  yesToNo: "YES → NO",
  noToYes: "NO → YES",
};

export function directionLabel(direction: string): string {
  return DIRECTION_LABELS[direction] ?? direction;
}

import { OUR_WALLETS } from "./traction";

export function summarizeActivity(
  transactions: ActivityTransaction[],
  options: { creatorWallet?: string } = {},
): MarketActivity {
  const traders = new Set<string>();
  let swaps = 0;
  let volumeRaw = 0;
  let lastBlockTime: number | null = null;

  for (const transaction of transactions) {
    // A swap with no USDC leg moved no money: it is not activity.
    if (transaction.failed || transaction.swaps <= 0 || transaction.usdcDeltaRaw === 0) continue;
    swaps += transaction.swaps;
    volumeRaw += transaction.usdcDeltaRaw / transaction.swaps * transaction.swaps;
    // Ours means the market creator OR a wallet we caused to exist: a burner
    // we created is not an outside trader.
    if (transaction.feePayer !== options.creatorWallet && !OUR_WALLETS.has(transaction.feePayer)) {
      traders.add(transaction.feePayer);
    }
    if (transaction.blockTime !== null && (lastBlockTime === null || transaction.blockTime > lastBlockTime)) {
      lastBlockTime = transaction.blockTime;
    }
  }

  const volumeUsdc = Number((volumeRaw / 10 ** USDC_DECIMALS).toFixed(6));
  const swapFeesUsdc = Number((volumeUsdc * SWAP_FEE_RATE).toFixed(6));
  return {
    swaps,
    traders: traders.size,
    volumeUsdc,
    swapFeesUsdc,
    protocolFeesUsdc: Number((swapFeesUsdc / 2).toFixed(6)),
    creatorFeesUsdc: Number((swapFeesUsdc / 2).toFixed(6)),
    lastSwapAt: lastBlockTime === null ? null : new Date(lastBlockTime * 1000).toISOString(),
  };
}

/** Builds the trade tape: one row per successful swap, newest first. */
export function summarizeTrades(
  transactions: ActivityTransaction[],
  options: { creatorWallet?: string } = {},
): Trade[] {
  const trades: Trade[] = [];
  for (const transaction of transactions) {
    if (transaction.failed) continue;
    for (const leg of transaction.legs ?? []) {
      trades.push({
        at: new Date((transaction.blockTime ?? 0) * 1000).toISOString(),
        label: directionLabel(leg.direction),
        size: Number((leg.amountInRaw / 10 ** USDC_DECIMALS).toFixed(6)),
        wallet: transaction.feePayer,
        // Ours means the market creator OR a wallet we caused to exist.
        ours: OUR_WALLETS.has(transaction.feePayer) || transaction.feePayer === options.creatorWallet,
      });
    }
  }
  return trades.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

function parseRawAmount(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (raw === null || raw === undefined) return null;
  const text = String(raw);
  try {
    // Anchor returns BN instances (decimal via toString); tolerate hex strings too.
    return Number(BigInt(/^0x/i.test(text) ? text : text));
  } catch {
    return null;
  }
}

function decodeSwapLeg(decoded: unknown): SwapLeg | null {
  if (!decoded || typeof decoded !== "object") return null;
  const record = decoded as { name?: string; data?: { direction?: Record<string, unknown>; amountIn?: unknown } };
  if (record.name !== "swap") return null;
  const direction = Object.keys(record.data?.direction ?? {})[0];
  if (!direction) return null;
  const amountInRaw = parseRawAmount(record.data?.amountIn);
  if (amountInRaw === null) return null;
  return { direction, amountInRaw };
}

export function extractSwapActivity(
  transaction: ParsedTransactionWithMeta,
  options: {
    programId: PublicKey;
    usdcMint: string;
    decodeInstruction: (data: string) => unknown;
  },
): ActivityTransaction {
  const feePayer = transaction.transaction.message.accountKeys[0]?.pubkey?.toBase58() ?? "unknown";
  let swaps = 0;
  const legs: SwapLeg[] = [];
  for (const instruction of transaction.transaction.message.instructions) {
    if (!("programId" in instruction) || !instruction.programId) continue;
    if (!instruction.programId.equals(options.programId) || !("data" in instruction) || !instruction.data) continue;
    let decoded: unknown = null;
    try { decoded = options.decodeInstruction(instruction.data); } catch { decoded = null; }
    const name = (decoded as { name?: string } | null)?.name;
    if (name !== "swap") continue;
    swaps += 1;
    const leg = decodeSwapLeg(decoded);
    if (leg) legs.push(leg);
  }

  const pre = new Map<number, number>();
  for (const balance of transaction.meta?.preTokenBalances ?? []) {
    if (balance.mint === options.usdcMint && balance.owner === feePayer) {
      pre.set(balance.accountIndex, Number(balance.uiTokenAmount.amount));
    }
  }
  let delta = 0;
  for (const balance of transaction.meta?.postTokenBalances ?? []) {
    if (balance.mint !== options.usdcMint || balance.owner !== feePayer) continue;
    const before = pre.get(balance.accountIndex);
    if (before === undefined) continue;
    delta += Number(balance.uiTokenAmount.amount) - before;
  }

  return {
    signature: transaction.transaction?.signatures?.[0],
    feePayer,
    failed: Boolean(transaction.meta?.err),
    swaps,
    usdcDeltaRaw: Math.abs(delta),
    blockTime: transaction.blockTime ?? null,
    legs,
  };
}

/** Reads live pm-AMM activity for one market straight from Solana. */
export async function fetchMarketActivity(
  client: PmAmmClient,
  marketPda: PublicKey,
  creatorWallet?: string,
  limit = DEFAULT_SIGNATURE_LIMIT,
): Promise<MarketActivity> {
  const activity = await fetchMarketTransactions(client, marketPda, limit);
  return summarizeActivity(activity, { creatorWallet });
}

/** Reads the recent swap tape for one market straight from Solana. */
export async function fetchMarketTrades(
  client: PmAmmClient,
  marketPda: PublicKey,
  limit = DEFAULT_SIGNATURE_LIMIT,
): Promise<Trade[]> {
  const activity = await fetchMarketTransactions(client, marketPda, limit);
  return summarizeTrades(activity);
}

/**
 * Reads the recent transactions for one market once.
 * The public devnet RPC rate-limits bursts, so the market page fetches once
 * and derives both the activity summary and the trade tape from it.
 */
export async function fetchMarketTransactions(
  client: PmAmmClient,
  marketPda: PublicKey,
  limit: number = DEFAULT_SIGNATURE_LIMIT,
): Promise<ActivityTransaction[]> {
  const connection = client.connection;
  const signatures = await connection.getSignaturesForAddress(marketPda, { limit });
  // A transaction that failed on chain is known, not unknown: it is excluded
  // from the activity counts (a failed swap is not a trade) but it does not
  // make the read incomplete.
  const failed = new Set(signatures.filter((signature) => signature.err).map((signature) => signature.signature));
  const transactions = await mapWithConcurrency(signatures, 3, async (signature) => {
    if (signature.err) return null;
    try {
      return await connection.getParsedTransaction(signature.signature, { maxSupportedTransactionVersion: 0 });
    } catch {
      return null;
    }
  });
  // A partial read must never look like "no trading happened": if any
  // transaction could not be fetched, the caller gets an error and shows an
  // honest "unavailable" state instead of a misleading zero.
  const unreadable = transactions.filter((transaction, index) => transaction === null && !failed.has(signatures[index].signature)).length;
  if (unreadable > 0) {
    throw new Error(`Incomplete chain read: ${unreadable} of ${signatures.length} transactions were unavailable`);
  }
  return transactions
    .filter((transaction): transaction is ParsedTransactionWithMeta => transaction !== null)
    .map((transaction) => extractSwapActivity(transaction, {
      programId: client.programId,
      usdcMint: client.collateralMint.toBase58(),
      decodeInstruction: (data) => {
        const coder = client.program.coder.instruction as unknown as {
          decode: (payload: string, encoding: string) => unknown;
        };
        return coder.decode(data, "base58") as { name: string };
      },
    }));
}