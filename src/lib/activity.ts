import type { ParsedTransactionWithMeta, PublicKey } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";

/** Minimal, SDK-free view of one transaction for the activity summarizer. */
export interface ActivityTransaction {
  feePayer: string;
  failed: boolean;
  swaps: number;
  usdcDeltaRaw: number;
  blockTime: number | null;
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
/** PREDICT charges 2% on the USDC leg, split 50/50 protocol and market creator. */
export const SWAP_FEE_RATE = 0.02;

export function summarizeActivity(
  transactions: ActivityTransaction[],
  options: { creatorWallet?: string } = {},
): MarketActivity {
  const traders = new Set<string>();
  let swaps = 0;
  let volumeRaw = 0;
  let lastBlockTime: number | null = null;

  for (const transaction of transactions) {
    if (transaction.failed || transaction.swaps <= 0) continue;
    swaps += transaction.swaps;
    volumeRaw += transaction.usdcDeltaRaw / transaction.swaps * transaction.swaps;
    if (transaction.feePayer !== options.creatorWallet) traders.add(transaction.feePayer);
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

export function extractSwapActivity(
  transaction: ParsedTransactionWithMeta,
  options: {
    programId: PublicKey;
    usdcMint: string;
    decodeInstruction: (data: string) => { name: string } | null;
  },
): ActivityTransaction {
  const feePayer = transaction.transaction.message.accountKeys[0]?.pubkey?.toBase58() ?? "unknown";
  let swaps = 0;
  for (const instruction of transaction.transaction.message.instructions) {
    if (!("programId" in instruction) || !instruction.programId) continue;
    if (!instruction.programId.equals(options.programId) || !("data" in instruction) || !instruction.data) continue;
    let decoded: { name: string } | null = null;
    try { decoded = options.decodeInstruction(instruction.data); } catch { decoded = null; }
    if (decoded?.name === "swap") swaps += 1;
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
    feePayer,
    failed: Boolean(transaction.meta?.err),
    swaps,
    usdcDeltaRaw: Math.abs(delta),
    blockTime: transaction.blockTime ?? null,
  };
}

/** Reads live pm-AMM activity for one market straight from Solana. */
export async function fetchMarketActivity(
  client: PmAmmClient,
  marketPda: PublicKey,
  creatorWallet?: string,
  limit = 25,
): Promise<MarketActivity> {
  const connection = client.connection;
  const signatures = await connection.getSignaturesForAddress(marketPda, { limit });
  const transactions = await Promise.all(signatures.map(async (signature) => {
    if (signature.err) return null;
    try {
      return await connection.getParsedTransaction(signature.signature, { maxSupportedTransactionVersion: 0 });
    } catch {
      return null;
    }
  }));
  const activity = transactions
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
  return summarizeActivity(activity, { creatorWallet });
}
