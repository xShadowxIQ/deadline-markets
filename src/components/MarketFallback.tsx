import { useEffect, useState } from "react";
import { ExternalLink, Github } from "lucide-react";
import { solscanAccountUrl } from "@pm-amm/sdk";
import { formatDate } from "../lib/view";
import { parseGitHubIssue } from "../lib/github";
import { fetchIssueResolution } from "../lib/github-api";
import type { MarketSummary } from "../lib/markets";

/**
 * The market page when the chain read failed.
 *
 * A throttled public RPC must not reduce a market to "not found". Everything
 * that does not need Solana is still available: the issue, the rule, the
 * deadline, the last published price and the GitHub evidence. Only the live
 * numbers and the trade form are missing, and the page says so.
 */
export function MarketFallback({ summary, marketId }: { summary: MarketSummary; marketId: string }) {
  const [issue, setIssue] = useState<{ title?: string; state?: string; user?: { login?: string }; html_url?: string; updated_at?: string } | null>(null);
  const [issueError, setIssueError] = useState("");

  useEffect(() => {
    let active = true;
    const ref = parseGitHubIssue(`https://github.com/${summary.issue.owner}/${summary.issue.repo}/issues/${summary.issue.number}`);
    if (!ref) return;
    fetchIssueResolution(ref, Math.floor(Date.now() / 1000))
      .then(({ issue: fetched }) => { if (active) setIssue(fetched as typeof issue); })
      .catch((error: unknown) => { if (active) setIssueError(error instanceof Error ? error.message : String(error)); });
    return () => { active = false; };
  }, [summary.issue.owner, summary.issue.repo, summary.issue.number]);

  return <main className="not-found market-fallback">
    <span className="eyebrow">MARKET #{marketId}</span>
    <h1>{issue?.title ?? "The devnet RPC is busy."}</h1>
    <div className="not-found-summary">
      <span className="market-source">{summary.issue.owner}/{summary.issue.repo}#{summary.issue.number}</span>
      <h2>Will it close by {formatDate(summary.endTs)}?</h2>
      <p>
        {summary.resolved
          ? `Settled — ${summary.winner?.toUpperCase()} won.`
          : `YES ${Math.round(summary.price * 100)}¢ · NO ${Math.round((1 - summary.price) * 100)}¢`}
        {" "}These are the last published figures; live pricing and trading need a chain read.
      </p>
      <div className="fallback-facts">
        <div><span>Resolution rule</span><code>deadline:{summary.issue.owner}/{summary.issue.repo}#{summary.issue.number}</code></div>
        <div><span>Deadline (UTC)</span><strong>{new Date(summary.endTs * 1000).toISOString()}</strong></div>
        <div><span>Issue state</span><strong>{issue?.state ? issue.state.toUpperCase() : "reading GitHub…"}</strong></div>
        <div><span>Opened by</span><strong>{issue?.user?.login ? `@${issue.user.login}` : "—"}</strong></div>
      </div>
      {issueError && <p className="muted-note">GitHub could not be read just now: {issueError.slice(0, 120)}</p>}
      <div className="proof-links">
        <a href={`https://github.com/${summary.issue.owner}/${summary.issue.repo}/issues/${summary.issue.number}`} target="_blank" rel="noreferrer">
          <Github size={14} /> GitHub issue <ExternalLink size={13} />
        </a>
        <a href={solscanAccountUrl(summary.pda, "devnet")} target="_blank" rel="noreferrer">
          Market account <ExternalLink size={13} />
        </a>
      </div>
      <div className="resolution-rule">
        <span>RESOLUTION RULE (CARRIED ON-CHAIN IN THE MARKET NAME)</span>
        <p>YES if the issue’s last close/reopen transition at the deadline is closed. Otherwise NO. GitHub timestamps at the deadline count.</p>
      </div>
      <div className="resolution-limitations">
        <p><strong>Trust boundary:</strong> the UI proposes the GitHub result, but cannot stop the creator submitting something else on-chain through another client. Verify the submitted outcome, not just this evidence check.</p>
        <p>If the creator never resolves, this market stays unsettled; V1 has no dispute or timeout path.</p>
      </div>
      <p className="muted-note">
        The rule, the deadline and the GitHub evidence are all readable without Solana. Only the live price,
        the trade form and the settlement state need a chain read — retry in a moment.
      </p>
    </div>
  </main>;
}
