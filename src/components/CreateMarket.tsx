import { ArrowRight, Check, ExternalLink, Github, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PmAmmClient } from "@pm-amm/sdk";
import { encodeMarketName, parseGitHubIssue } from "../lib/github";
import type { IssueRef } from "../lib/github";
import { fetchGitHubIssue } from "../lib/github-api";
import { LOW_FOR_CREATE } from "../lib/burner";
import type { GitHubIssue } from "../lib/resolution";
import { friendlyError } from "../lib/view";

export function CreateMarket({ client, fund, solBalance, onClose, onCreated, initialIssueUrl }: {
  client: PmAmmClient | null;
  /** Funds the temporary wallet on demand (creating a market costs fees + rent). */
  fund?: () => Promise<boolean>;
  /** The wallet's devnet SOL balance, if known (creating a market rents accounts). */
  solBalance?: number | null;
  onClose: () => void;
  onCreated: (id: string) => void;
  initialIssueUrl?: string;
}) {
  const [url, setUrl] = useState(initialIssueUrl ?? "");
  // Default to a day, not six minutes: a market that expires before a judge
  // can look at it teaches nobody anything.
  const [duration, setDuration] = useState(86400);
  const [liquidity, setLiquidity] = useState("50");
  const [issueRef, setIssueRef] = useState<IssueRef | null>(null);
  const [issue, setIssue] = useState<GitHubIssue | null>(null);
  const [checking, setChecking] = useState(false);
  const [creating, setCreating] = useState(false);
  const loading = checking || creating;
  const [error, setError] = useState("");
  const latestRequest = useRef(0);

  useEffect(() => () => {
    latestRequest.current += 1;
  }, []);

  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape" && !loading) onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [loading, onClose]);

  // A modal must keep the keyboard inside it and must not let the page behind
  // it scroll: otherwise Tab walks into the header while the dialog is open.
  const dialogRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusable = () => Array.from(
      dialog?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex=\"-1\"])",
      ) ?? [],
    ).filter((element) => element.offsetParent !== null || element === document.activeElement);
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  const checkIssue = async (): Promise<{ ref: IssueRef; issue: GitHubIssue } | null> => {
    const request = ++latestRequest.current;
    setError("");
    const ref = parseGitHubIssue(url);
    if (!ref) {
      setError("Paste a valid public GitHub issue URL, like github.com/owner/repo/issues/1.");
      return null;
    }
    try {
      encodeMarketName(ref);
    } catch (caught) {
      setError(friendlyError(caught));
      return null;
    }
    setChecking(true);
    try {
      const receipt = await fetchGitHubIssue(ref);
      if (request !== latestRequest.current) return null;
      if (receipt.state !== "open") throw new Error("That issue is already closed. Choose an open issue so the outcome is not known.");
      setIssueRef(ref);
      setIssue(receipt);
      return { ref, issue: receipt };
    } catch (caught) {
      if (request === latestRequest.current) setError(friendlyError(caught));
      return null;
    } finally {
      if (request === latestRequest.current) setChecking(false);
    }
  };

  const create = async () => {
    if (!client) return setError("Your devnet wallet is still being prepared.");
    const checked = await checkIssue();
    if (!checked) return;
    const amount = Number(liquidity);
    if (!Number.isFinite(amount) || amount < 10 || amount > 500) {
      return setError("Initial liquidity must be between 10 and 500 mUSDC.");
    }
    setCreating(true);
    setError("");
    try {
      if (fund) {
        const funded = await fund();
        if (!funded) {
          setError("Your test wallet could not be funded. Close this, use the banner to fund it, and try again.");
          return;
        }
      }
      if (solBalance !== null && solBalance !== undefined && solBalance < LOW_FOR_CREATE.sol) {
        setError(`Creating a market needs about ${LOW_FOR_CREATE.sol} devnet SOL for rent and fees — this wallet has ${solBalance.toFixed(4)}. Fund it from the banner, then try again.`);
        return;
      }
      const result = await client.send.createMarket({
        name: encodeMarketName(checked.ref),
        durationSecs: duration,
        initialPriceBps: 5000,
        depositUsdc: amount,
      });
      onCreated(result.marketId.toString());
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setCreating(false);
    }
  };

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) onClose(); }}>
    <section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-title" ref={dialogRef}>
      <div className="modal-heading">
        <div><span className="eyebrow">NEW ON-CHAIN MARKET</span><h2 id="create-title">Put a deadline on it.</h2></div>
        <button className="icon-button" onClick={onClose} disabled={loading} aria-label="Close"><X /></button>
      </div>
      <label className="field-label" htmlFor="issue-url">PUBLIC GITHUB ISSUE</label>
      <div className="url-input"><Github size={19} /><input id="issue-url" autoFocus type="url" placeholder="https://github.com/owner/repo/issues/123" value={url} disabled={creating} onChange={(event) => {
        if (creating) return;
        latestRequest.current += 1;
        setUrl(event.target.value);
        setIssue(null);
        setIssueRef(null);
        setError("");
        setChecking(false);
      }} /></div>
      <p className="field-hint">The issue must be open. Its URL becomes the market’s permanent resolution rule.</p>

      {issue && issueRef && <div className="issue-preview">
        <div className="preview-check"><Check size={18} /></div>
        <div><span>{issueRef.owner}/{issueRef.repo}#{issueRef.number}</span><strong>{issue.title}</strong><small>OPEN · @{issue.user?.login ?? "unknown"}</small></div>
        <a href={issue.html_url} target="_blank" rel="noreferrer" aria-label="Open GitHub issue"><ExternalLink size={17} /></a>
      </div>}

      <div className="form-grid">
        <div>
          <span className="field-label">DEADLINE FROM NOW</span>
          <div className="duration-options">
            {[[360, "6 minutes"], [3600, "1 hour"], [86400, "24 hours"], [604800, "7 days"]].map(([seconds, label]) => <button key={seconds} className={duration === seconds ? "selected" : ""} onClick={() => setDuration(Number(seconds))}>{label}</button>)}
          </div>
        </div>
        <label>STARTING LIQUIDITY
          <div className="amount-field"><input type="number" min="10" max="500" step="10" value={liquidity} onChange={(event) => setLiquidity(event.target.value)} /><span>mUSDC</span></div>
        </label>
      </div>
      <div className="rule-receipt">
        <span>RESOLUTION RULE</span>
        <p>YES if the issue’s last close/reopen transition at the deadline is <strong>closed</strong>. Otherwise NO. GitHub timestamps at the deadline count.</p>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <p>Devnet only. Your liquidity backs the AMM; LP losses are possible.</p>
        {!issue ? <button className="button button-primary" onClick={checkIssue} disabled={loading || !url}> {loading ? <span className="button-loader" /> : <Github size={17} />} Check issue</button> :
          <button className="button button-primary" onClick={create} disabled={loading}>{loading ? <span className="button-loader" /> : <ArrowRight size={17} />} Create on Solana</button>}
      </div>
    </section>
  </div>;
}
