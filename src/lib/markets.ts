import { decodeName } from "@pm-amm/sdk";
import type { MarketAccount, PmAmmClient } from "@pm-amm/sdk";
import type { PublicKey } from "@solana/web3.js";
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

interface MarketAccountResult {
  publicKey: PublicKey;
  account: MarketAccount;
}

interface MarketAccountNamespace {
  market: {
    all(filters: (
      { dataSize: number } | { memcmp: { offset: number; bytes: string } }
    )[]): Promise<MarketAccountResult[]>;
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

export async function fetchDeadlineMarkets(client: PmAmmClient): Promise<DeadlineMarket[]> {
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
