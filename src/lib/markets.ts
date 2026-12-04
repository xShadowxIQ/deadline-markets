import { decodeName } from "@pm-amm/sdk";
import type { MarketAccount, PmAmmClient } from "@pm-amm/sdk";
import type { PublicKey } from "@solana/web3.js";
import { parseMarketName } from "./github";
import type { IssueRef } from "./github";
import { marketState } from "./pm-amm-helpers";
import type { MarketState } from "./pm-amm-helpers";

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
  const accounts = await client.fetchAllMarkets(443);
  return accounts
    .map(({ publicKey, account }) => toDeadlineMarket(publicKey, account))
    .filter((market): market is DeadlineMarket => market !== null)
    .sort((a, b) => Number(b.account.startTs.sub(a.account.startTs)));
}
