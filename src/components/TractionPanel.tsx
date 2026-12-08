import { useEffect, useRef, useState } from "react";
import { Activity, ExternalLink, ShieldCheck } from "lucide-react";
import type { PmAmmClient } from "@pm-amm/sdk";
import { fetchMarketTransactions } from "../lib/activity";
import { withRetries, withTimeout } from "../lib/async";
import { AUDITED_TRACTION, fetchPublishedTraction, publishedTractionToSummary, summarizeTraction } from "../lib/traction";
import type { TractionSummary } from "../lib/traction";
import type { DeadlineMarket } from "../lib/markets";

const TRACTION_ARTIFACT = "https://github.com/xShadowxIQ/deadline-markets/blob/main/artifacts/traction.json";

/**
 * Live traction, decoded from chain with the same rule the repo report uses:
 * third-party wallets only, the project's own trades shown separately.
 */
export function TractionPanel({ markets, client }: { markets: DeadlineMarket[]; client: PmAmmClient | null }) {
  const [summary, setSummary] = useState<TractionSummary | null>(null);
  /** When the live chain read finished - a number without a time goes stale silently. */
  const [readAt, setReadAt] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** The last audited reading, used when the live chain read cannot complete. */
  const [published, setPublished] = useState<{ summary: TractionSummary; generatedAt: string } | null>(
    // Start from the audit embedded in the build: a number at zero
    // milliseconds, whatever the browser's connections are doing.
    { summary: publishedTractionToSummary(AUDITED_TRACTION), generatedAt: AUDITED_TRACTION.generatedAt },
  );
  const marketsRef = useRef(markets);
  marketsRef.current = markets;
  // The market list is re-created on every poll, so depend on the market set
  // itself: the chain read must not repeat every 20 seconds.
  const marketKey = markets.map((market) => market.pda).join(",");

  // The audited reading does NOT depend on the chain: load it on its own so
  // a busy RPC still leaves the panel with a number (and a timestamp).
  useEffect(() => {
    let active = true;
    void fetchPublishedTraction().then((audit) => {
      if (active && audit) setPublished({ summary: publishedTractionToSummary(audit), generatedAt: audit.generatedAt });
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!client || !marketKey) return;
    let active = true;
    setReading(true);
    const run = async () => {
      try {
        const perMarket = await withRetries(() => withTimeout(Promise.all(marketsRef.current.map(async (market) => ({
          creatorWallet: market.authority,
          transactions: await fetchMarketTransactions(client, market.pda, 50),
        }))), 18_000, "traction read"), 2, 8_000);
        if (active) { setSummary(summarizeTraction(perMarket)); setReadAt(new Date().toISOString()); setStalled(false); }
      } catch {
        if (active) { setSummary(null); setStalled(true); }
        // The audited report (fetched above) stays on screen, labelled with its
        // timestamp, so the panel never goes blank.
      } finally {
        if (active) setReading(false);
      }
    };
    void run();
    return () => { active = false; };
  }, [client, marketKey, attempt]);

  const shown = summary ?? published?.summary ?? null;
  const auditedAt = published
    ? `last audited reading ${new Date(published.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC`
    : null;
  const shownAt = summary ? null : auditedAt;

  return <section className="traction-panel">
    <div className="section-label"><Activity size={15} /> {summary ? "LIVE TRACTION · DECODED FROM CHAIN" : published ? "TRACTION · LAST AUDITED READING" : reading ? "TRACTION · READING THE CHAIN" : "LIVE TRACTION · DECODED FROM CHAIN"}</div>
    {readAt && <small className="traction-stamp">read from chain at {readAt.slice(11, 16)} UTC</small>}
    <div className="traction-grid">
      <div className="traction-primary">
        <span>Third-party wallets</span>
        <strong>{shown ? shown.thirdPartyWallets : "—"}</strong>
        <small>{shown ? `${shown.thirdPartySwaps} swaps · ${shown.thirdPartyVolumeUsdc.toFixed(2)} mUSDC volume` : stalled
          ? "could not complete the chain read — the public devnet RPC is busy"
          : reading ? "reading on-chain swaps…" : "read chain to count"}</small>
        {shownAt && <small className="traction-stamp">{shownAt}</small>}
        {summary && auditedAt && <small className="traction-stamp">fallback reading: {auditedAt}</small>}
        {stalled && <button className="traction-retry" onClick={() => setAttempt((value) => value + 1)} disabled={reading}>
          {reading ? "Retrying the chain read…" : "Retry the chain read"}
        </button>}
      </div>
      <div>
        <span>Third-party swap fees</span>
        <strong>{shown ? shown.thirdPartySwapFeesUsdc.toFixed(3) : "—"}</strong>
        <small>mUSDC total (2% of the volume shown)</small>
      </div>
      <div>
        <span>Third-party creator fees</span>
        <strong>{shown ? shown.thirdPartyCreatorFeesUsdc.toFixed(3) : "—"}</strong>
        <small>mUSDC to market creators</small>
      </div>
      <div className="traction-excluded">
        <span>Our swaps (excluded)</span>
        <strong>{shown ? shown.projectSwaps : "—"}</strong>
        <small>{shown ? `${shown.projectVolumeUsdc.toFixed(2)} mUSDC volume · ${shown.projectSwapFeesUsdc.toFixed(3)} mUSDC fees` : "our own trades"}</small>
      </div>
    </div>
    <p className="traction-note">
      <ShieldCheck size={14} /> Only successful swap instructions from wallets that are neither the market creator nor a wallet we created ourselves count as traction. Failed transactions and our own trades are excluded and shown separately — never rounded up.
      <a href={TRACTION_ARTIFACT} target="_blank" rel="noreferrer">Full report (JSON) <ExternalLink size={13} /></a>
    </p>
  </section>;
}
