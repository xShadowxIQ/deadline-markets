import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ExternalLink, FlaskConical, Github, Plus } from "lucide-react";
import { fetchIssueResolution } from "../lib/github-api";
import { parseGitHubIssue } from "../lib/github";
import { parseUtcDeadline } from "../lib/utc-deadline";
import { deadlinePresets, simulateOutcome } from "../lib/simulator";
import type { SimulationResult } from "../lib/simulator";
import { friendlyError } from "../lib/view";
import { ShareButtons } from "./ShareButtons";

const APP_ORIGIN = "https://xshadowxiq.github.io/deadline-markets";

export function RuleSimulator({ defaultIssueUrl, onCreateMarket }: { defaultIssueUrl?: string; onCreateMarket?: (issueUrl: string) => void }) {
  const [url, setUrl] = useState(defaultIssueUrl ?? "");
  const [presetId, setPresetId] = useState<string>("now");
  const [custom, setCustom] = useState("");
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [issueUrl, setIssueUrl] = useState("");
  const [issueOwner, setIssueOwner] = useState("");
  const [issueRepo, setIssueRepo] = useState("");
  const [issueNumber, setIssueNumber] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  /** The deadline the current verdict was produced for (not the form's). */
  const [ranDeadline, setRanDeadline] = useState<number | null>(null);
  /** True when the inputs changed after the last run. */
  const [dirty, setDirty] = useState(false);

  const now = Math.floor(Date.now() / 1000);
  const presets = useMemo(() => deadlinePresets(now), [now]);

  // A market page can deep-link here with the issue already filled in.
  useEffect(() => {
    if (defaultIssueUrl) return;
    const match = /[?&]issue=([^&]+)/.exec(window.location.hash);
    if (!match) return;
    const parsed = /^([^/]+)\/([^#]+)#(\d+)$/.exec(decodeURIComponent(match[1]));
    if (parsed) setUrl(`https://github.com/${parsed[1]}/${parsed[2]}/issues/${parsed[3]}`);
  }, [defaultIssueUrl]);

  const deadlineLabel = (deadlineTs: number | null) =>
    deadlineTs === null ? "—" : new Date(deadlineTs * 1000).toISOString().replace("T", " ").replace(".000Z", " UTC");

  // Read the form's live DOM values on submit: a typed URL must never be one
  // keystroke behind the verdict.
  const run = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const issueInput = String(data.get("issueUrl") ?? "").trim();
    const deadlineChoice = String(data.get("deadline") ?? "now");
    const customInput = String(data.get("customDeadline") ?? "").trim();

    const ref = parseGitHubIssue(issueInput);
    if (!ref) {
      setError("Enter a GitHub issue URL like https://github.com/owner/repo/issues/12");
      setResult(null);
      return;
    }
    let deadlineTs: number | null = null;
    if (deadlineChoice === "custom") {
      // The field says UTC, so parse it as UTC: Date.parse would read a
      // zone-less value as local time and shift the verdict.
      deadlineTs = parseUtcDeadline(customInput);
    } else {
      deadlineTs = presets.find((preset) => preset.id === deadlineChoice)?.deadlineTs ?? null;
    }
    if (deadlineTs === null) {
      setError(deadlineChoice === "custom"
        ? "Type the deadline in UTC, like 2026-12-31T23:59"
        : "Pick a deadline, or type a date and time");
      setResult(null); // never leave a stale verdict next to an error
      return;
    }

    setBusy(true);
    setError("");
    setRanDeadline(deadlineTs);
    setDirty(false);
    try {
      const { issue, events } = await fetchIssueResolution(ref, deadlineTs);
      setResult(simulateOutcome(issue, events, deadlineTs));
      setIssueUrl(issue.html_url);
      setIssueOwner(ref.owner);
      setIssueRepo(ref.repo);
      setIssueNumber(String(ref.number));
    } catch (caught) {
      setError(friendlyError(caught));
      setResult(null);
      setRanDeadline(null);
    } finally {
      setBusy(false);
    }
  };

  const shownDeadline = ranDeadline;

  return <section className="simulator-panel">
    <div className="section-label"><FlaskConical size={15} /> TEST THE RESOLUTION RULE</div>
    <h2>Would this issue have closed by a given date?</h2>
    <p className="simulator-lead">
      Paste any public GitHub issue and replay its close/reopen history against a deadline.
      This is the same deterministic rule the markets settle with — and it submits nothing on-chain.
    </p>

    <form className="simulator-controls" onSubmit={(event) => void run(event)}>
      <label>
        <span>Issue URL</span>
        <input
          name="issueUrl"
          aria-label="Issue URL"
          value={url}
          placeholder="https://github.com/owner/repo/issues/12"
          onChange={(event) => { setUrl(event.target.value); setDirty(true); }}
        />
      </label>
      <label>
        <span>Deadline</span>
        <select name="deadline" aria-label="Deadline" value={presetId} onChange={(event) => { setPresetId(event.target.value); setDirty(true); }}>
          {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
          <option value="custom">Custom date</option>
        </select>
      </label>
      {presetId === "custom" && (
        <label>
          <span>Custom deadline (UTC)</span>
          <input name="customDeadline" aria-label="Custom deadline" value={custom} placeholder="2026-12-31T23:59" onChange={(event) => { setCustom(event.target.value); setDirty(true); }} />
        </label>
      )}
      <button className="button button-primary" type="submit" disabled={busy}>
        {busy ? "Reading GitHub…" : "Run simulation"}
      </button>
    </form>

    {error && <p className="form-error" role="alert">{error}</p>}

    {result && <div className="simulator-result">
      <div className="simulator-verdict">
        <span>Verdict at {deadlineLabel(shownDeadline)}</span>
        {dirty && <span className="simulator-stale-note">Inputs changed — run again to update this verdict.</span>}
        <strong className={result.outcome === "yes" ? "is-yes" : "is-no"}>{result.outcome.toUpperCase()}</strong>
        <p>{result.reason}</p>
      </div>
      <div className="simulator-evidence">
        <div className="section-label"><Github size={14} /> GITHUB EVIDENCE</div>
        <ul>
          {result.transitions.length === 0 && <li>No close or reopen event on this issue’s timeline.</li>}
          {result.transitions.map((transition) => (
            <li key={`${transition.kind}-${transition.ts}`} className={transition.afterDeadline ? "is-after" : ""}>
              <strong>{transition.kind === "closed" ? "Closed" : "Reopened"}</strong> {transition.at}
              {transition.afterDeadline && <em>after the deadline — not counted</em>}
            </li>
          ))}
        </ul>
        <p className="simulator-issue-state">Issue state today: <strong>{result.issueState}</strong></p>
        <a className="tx-link" href={`${issueUrl}/timeline`} target="_blank" rel="noreferrer">
          Verify on GitHub <ExternalLink size={14} />
        </a>
      </div>
      <p className="simulator-caveat">
        <strong>Simulation only.</strong> Nothing was submitted on-chain and no market moved. A live market is
        resolved by its creator submitting the outcome on-chain — this panel only shows what the public record
        says the rule would produce.
      </p>
      <ShareButtons
        label="SHARE THIS CHECK"
        marketUrl={`${APP_ORIGIN}#/simulate?issue=${encodeURIComponent(`${issueOwner}/${issueRepo}#${issueNumber}`)}`}
        text={`Will ${issueOwner}/${issueRepo}#${issueNumber} close by the deadline? Check it against the same deterministic rule Deadline settles with — PREDICT pm-AMM, Solana devnet.`}
      />
      {onCreateMarket && (
        <div className="simulator-actions">
          <button className="button button-primary" onClick={() => onCreateMarket(issueUrl || url.trim())}>
            <Plus size={16} /> Create a market on this issue
          </button>
          <span className="simulator-actions-hint">Opens the market form with this issue prefilled — you set the deadline and seed liquidity.</span>
        </div>
      )}
    </div>}
  </section>;
}
