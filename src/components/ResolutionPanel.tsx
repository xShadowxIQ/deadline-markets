import { Check, ExternalLink, FileCheck2, Github, LockKeyhole, X } from "lucide-react";
import { useState } from "react";
import { solscanTxUrl } from "@pm-amm/sdk";
import type { PmAmmClient } from "@pm-amm/sdk";
import type { PublicKey } from "@solana/web3.js";
import { fetchIssueResolution } from "../lib/github-api";
import type { DeadlineMarket } from "../lib/markets";
import type { Resolution } from "../lib/resolution";
import { friendlyError, shortKey } from "../lib/view";

export function ResolutionPanel({ market, client, publicKey, onChanged }: {
  market: DeadlineMarket;
  client: PmAmmClient | null;
  publicKey: PublicKey | null;
  onChanged: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [evidence, setEvidence] = useState<Resolution | null>(null);
  const [error, setError] = useState("");
  const [lastTx, setLastTx] = useState("");
  const isAuthority = publicKey?.toBase58() === market.authority;

  const check = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchIssueResolution(market.issue, market.endTs);
      setEvidence(result.resolution);
    } catch (caught) { setError(friendlyError(caught)); }
    finally { setLoading(false); }
  };

  const resolve = async () => {
    if (!client || !evidence) return;
    setLoading(true);
    setError("");
    try {
      const signature = await client.send.resolveMarket(market.pda, evidence.outcome);
      setLastTx(signature);
      await onChanged();
    } catch (caught) { setError(friendlyError(caught)); }
    finally { setLoading(false); }
  };

  return <section className="resolution-panel">
    <div className="resolution-panel-heading"><FileCheck2 size={20} /><div><span className="panel-kicker">DETERMINISTIC GITHUB EVIDENCE</span><h3>Check the public evidence.</h3></div></div>
    <div className="resolution-rule"><span>RULE ENCODED IN MARKET #{market.id}</span><p>Replay every GitHub <code>closed</code> and <code>reopened</code> event through <strong>{new Date(market.endTs * 1000).toISOString()}</strong>. Closed means YES; open means NO.</p></div>
    <div className="resolution-limitations">
      <p><strong>Trust boundary:</strong> This UI proposes the GitHub result, but cannot stop the creator submitting something else on-chain through another client. Verify the submitted outcome, not just this evidence check.</p>
      <p>If the creator never resolves, this market stays unsettled; V1 has no dispute or timeout path.</p>
    </div>
    {!market.state.expired ? <div className="resolution-wait"><LockKeyhole size={17} /><p>Resolution unlocks when the on-chain deadline ends. The current GitHub state cannot settle it early.</p></div> : !evidence ? <>
      <p className="resolution-explainer">The deadline has passed. Fetch the issue receipt and its event timeline to propose a result. The creator still chooses what to submit on-chain.</p>
      <button className="button button-dark" onClick={check} disabled={loading}>{loading ? <span className="button-loader" /> : <Github size={17} />} Check GitHub evidence</button>
    </> : <div className={`evidence-result ${evidence.outcome}`}>
      <div className="evidence-verdict">{evidence.outcome === "yes" ? <Check size={25} /> : <X size={25} />}<div><span>GITHUB SAYS</span><strong>{evidence.outcome.toUpperCase()}</strong></div></div>
      <p>{evidence.reason}</p>
      <a href={market.issue ? `https://github.com/${market.issue.owner}/${market.issue.repo}/issues/${market.issue.number}` : "#"} target="_blank" rel="noreferrer">Inspect source issue <ExternalLink size={14} /></a>
      {isAuthority ? <button className={`button ${evidence.outcome === "yes" ? "button-primary" : "button-no"}`} onClick={resolve} disabled={loading || !client}>{loading ? <span className="button-loader" /> : <FileCheck2 size={17} />} Resolve {evidence.outcome.toUpperCase()} on Solana</button> : <p className="authority-note"><LockKeyhole size={14} /> Only the market creator ({shortKey(market.authority)}) can submit through this UI. PREDICT accepts either outcome from that authority.</p>}
    </div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {lastTx && <a className="tx-link" href={solscanTxUrl(lastTx, "devnet")} target="_blank" rel="noreferrer">Resolution transaction <ExternalLink size={14} /></a>}
    <a className="tx-link" href={`#/simulate?issue=${encodeURIComponent(`${market.issue.owner}/${market.issue.repo}#${market.issue.number}`)}`}>Test this rule on a different date <ExternalLink size={14} /></a>
  </section>;
}
