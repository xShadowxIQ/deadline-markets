import { useEffect, useRef, useState } from "react";
import { Activity, ExternalLink, ShieldCheck } from "lucide-react";
import type { PmAmmClient } from "@pm-amm/sdk";
import { fetchMarketTransactions } from "../lib/activity";
import { withRetries, withTimeout } from "../lib/async";
import { summarizeTraction } from "../lib/traction";
import type { TractionSummary } from "../lib/traction";
import type { DeadlineMarket } from "../lib/markets";

const TRACTION_ARTIFACT = "https://github.com/xShadowxIQ/deadline-markets/blob/main/artifacts/traction.json";

/**
 * Live traction, decoded from chain with the same rule the repo report uses:
 * third-party wallets only, the project's own trades shown separately.
 */
export function TractionPanel({ markets, client }: { markets: DeadlineMarket[]; client: PmAmmClient | null }) {
  const [summary, setSummary] = useState<TractionSummary | null>(null);
  const [reading, setReading] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const marketsRef = useRef(markets);
  marketsRef.current = markets;
  // The market list is re-created on every poll, so depend on the market set
  // itself: the chain read must not repeat every 20 seconds.
  const marketKey = markets.map((market) => market.pda).join(",");

  useEffect(() => {
    if (!client || !marketKey) return;
    let active = true;
    setReading(true);
    const run = async () => {
      try {
        const perMarket = await withRetries(() => withTimeout(Promise.all(marketsRef.current.map(async (market) => ({
          creatorWallet: market.authority,
          transactions: await fetchMarketTransactions(client, market.pda, 4),
        }))), 25_000, "traction read"), 2, 10_000);
        if (active) { setSummary(summarizeTraction(perMarket)); setStalled(false); }
      } catch {
        if (active) { setSummary(null); setStalled(true); }
      } finally {
        if (active) setReading(false);
      }
    };
    void run();
    return () => { active = false; };
  }, [client, marketKey, attempt]);

  if (!client) return null;

  return <section className="traction-panel">
    <div className="section-label"><Activity size={15} /> LIVE TRACTION · DECODED FROM CHAIN</div>
    <div className="traction-grid">
      <div className="traction-primary">
        <span>Third-party wallets</span>
        <strong>{summary ? summary.thirdPartyWallets : "—"}</strong>
        <small>{summary ? `${summary.thirdPartySwaps} swaps · ${summary.thirdPartyVolumeUsdc.toFixed(2)} mUSDC volume` : stalled
          ? "could not complete the chain read — the public devnet RPC is busy"
          : reading ? "reading on-chain swaps…" : "read chain to count"}</small>
        {stalled && !reading && <button className="traction-retry" onClick={() => setAttempt((value) => value + 1)}>Retry the chain read</button>}
      </div>
      <div>
        <span>Third-party swap fees</span>
        <strong>{summary ? summary.thirdPartySwapFeesUsdc.toFixed(3) : "—"}</strong>
        <small>mUSDC to the protocol</small>
      </div>
      <div>
        <span>Creator fees</span>
        <strong>{summary ? summary.thirdPartyCreatorFeesUsdc.toFixed(3) : "—"}</strong>
        <small>mUSDC to market creators</small>
      </div>
      <div className="traction-excluded">
        <span>Project wallet (excluded)</span>
        <strong>{summary ? summary.projectSwaps : "—"}</strong>
        <small>{summary ? `${summary.projectVolumeUsdc.toFixed(2)} mUSDC volume · ${summary.projectSwapFeesUsdc.toFixed(3)} mUSDC fees` : "our own trades"}</small>
      </div>
    </div>
    <p className="traction-note">
      <ShieldCheck size={14} /> Only successful swap instructions from wallets that are not the market creator count as traction. Failed transactions and our own trades are excluded and shown separately — never rounded up.
      <a href={TRACTION_ARTIFACT} target="_blank" rel="noreferrer">Full audit <ExternalLink size={13} /></a>
    </p>
  </section>;
}
