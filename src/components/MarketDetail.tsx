import { ArrowLeft, ArrowUpRight, Check, ExternalLink, Github, Radio, X } from "lucide-react";
import { useEffect, useState } from "react";
import { solscanAccountUrl } from "@pm-amm/sdk";
import type { DeadlineMarket } from "../lib/markets";
import { fetchGitHubIssue } from "../lib/github-api";
import type { GitHubIssue } from "../lib/resolution";
import { formatCountdown } from "../lib/format";
import { formatDate, friendlyError, shortKey } from "../lib/view";
import { fetchMarketTransactions, summarizeActivity, summarizeTrades } from "../lib/activity";
import { withRetries, withTimeout } from "../lib/async";
import type { MarketActivity, Trade } from "../lib/activity";
import { TradePanel } from "./TradePanel";
import { LpPanel } from "./LpPanel";
import { ShareButtons } from "./ShareButtons";
import { ResolutionPanel } from "./ResolutionPanel";
import type { useBurnerWallet } from "../hooks/useBurnerWallet";

type Wallet = ReturnType<typeof useBurnerWallet>;

export function MarketDetail({ market, wallet, onChanged, notify }: {
  market: DeadlineMarket;
  wallet: Wallet;
  onChanged: () => Promise<void>;
  notify: (message: string, tone?: "success" | "error") => void;
}) {
  const [issue, setIssue] = useState<GitHubIssue | null>(null);
  const [issueError, setIssueError] = useState("");
  const [activity, setActivity] = useState<MarketActivity | null>(null);
  /** True while a trade is in flight: background reads must not compete. */
  const [trading, setTrading] = useState(false);
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [activityStalled, setActivityStalled] = useState(false);
  const issueUrl = `https://github.com/${market.issue.owner}/${market.issue.repo}/issues/${market.issue.number}`;
  const yes = market.state.price * 100;

  useEffect(() => {
    let active = true;
    fetchGitHubIssue(market.issue).then((result) => {
      if (active) { setIssue(result); setIssueError(""); }
    }).catch((error) => { if (active) setIssueError(friendlyError(error)); });
    return () => { active = false; };
  }, [market.issue]);

  useEffect(() => {
    let active = true;
    const client = wallet.client;
    if (!client) return () => { active = false; };
    const pmAmm = client;
    // While a trade is in flight the visitor's transaction gets the RPC budget.
    if (trading) return () => { active = false; };
    // Let the page settle first, and stay out of the way while the visitor is
    // trading: the public RPC has a request budget and a judge's click should
    // not compete with our background reads.
    const timer = window.setTimeout(() => { void read(); }, 1_200);
    async function read() {
      // Clear the previous market's numbers immediately: showing them for the
      // new market would be wrong on-chain data, not a loading state.
      setActivity(null);
      setTrades(null);
      setActivityStalled(false);
      // One RPC pass: derive the activity summary and the trade tape from it.
      // Bounded: a judge must not stare at a spinner for two minutes. Two
      // attempts, then the explicit "unavailable" message.
      withRetries(() => withTimeout(fetchMarketTransactions(pmAmm, market.pda), 15_000, "market activity"), 2, 8_000)
        .then((result) => {
          if (!active) return;
          setActivity(summarizeActivity(result, { creatorWallet: market.authority }));
          setTrades(summarizeTrades(result, { creatorWallet: market.authority }));
          setActivityStalled(false);
        })
        .catch(() => {
          if (!active) return;
          setActivity(null);
          setTrades(null);
          setActivityStalled(true);
        });
    }
    return () => { active = false; window.clearTimeout(timer); };
  }, [wallet.client, market.pda, market.authority, trading]);

  return <main className="detail-page">
    <div className="detail-nav"><a href="#/"><ArrowLeft size={16} /> All markets</a><span>MARKET #{market.id}</span></div>
    <div className="market-detail-grid">
      <div className="detail-main">
        <div className="detail-status-line">
          <span className={`status-tag ${market.state.resolved ? "resolved" : market.state.expired ? "ended" : "open"}`}>
            {market.state.resolved ? <Check size={13} /> : market.state.expired ? <Radio size={13} /> : <span className="live-dot" />}
            {market.state.resolved ? "RESOLVED" : market.state.expired ? "AWAITING RESOLUTION" : "MARKET OPEN"}
          </span>
          <span>Solana devnet</span>
        </div>
        <a className="detail-repo" href={issueUrl} target="_blank" rel="noreferrer"><Github size={17} />{market.issue.owner}/{market.issue.repo}#{market.issue.number}<ArrowUpRight size={15} /></a>
        <h1>{issue?.title ?? "Will this issue close on time?"}</h1>
        <p className="detail-question">Will <strong>{market.issue.owner}/{market.issue.repo}#{market.issue.number}</strong> be closed at {formatDate(market.endTs)}?</p>
        <ShareButtons
          marketUrl={`https://xshadowxiq.github.io/deadline-markets/#/market/${market.id}`}
          text={`Will ${market.issue.owner}/${market.issue.repo}#${market.issue.number} close by ${formatDate(market.endTs)}? Trading on PREDICT's pm-AMM — Solana devnet, test funds only.`}
        />

        <section className="probability-hero">
          {market.state.resolved ? <div className={`hero-result ${market.state.winner}`}>
            {market.state.winner === "yes" ? <Check size={34} /> : <X size={34} />}<div><strong>{market.state.winner?.toUpperCase()}</strong><span>winning outcome</span></div>
          </div> : <div className="hero-probability"><strong>{yes.toFixed(0)}<small>%</small></strong><span>chance of YES</span></div>}
          <div className="hero-deadline"><span>{market.state.resolved ? "DEADLINE PASSED" : market.state.expired ? "DEADLINE REACHED" : "TIME REMAINING"}</span><strong>{market.state.resolved ? formatDate(market.endTs) : formatCountdown(market.state.secondsLeft)}</strong><small>{new Date(market.endTs * 1000).toISOString()}</small></div>
          <div className="hero-meter"><span style={{ width: `${market.state.resolved && market.state.winner === "no" ? 0 : yes}%` }} /></div>
          <div className="hero-meter-labels"><span>YES · {yes.toFixed(1)}%</span><span>NO · {(100 - yes).toFixed(1)}%</span></div>
        </section>
      </div>

      <div className="detail-rest">
        <section className="activity-strip">
          <div className="section-label"><Radio size={15} /> PM-AMM ACTIVITY · {activityStalled ? "UNAVAILABLE" : "READ FROM CHAIN"}</div>
          {activity ? <div className="activity-grid">
            <div><span>Traders</span><strong>{activity.traders}</strong><small>our wallets excluded</small></div>
            <div><span>Swaps</span><strong>{activity.swaps}</strong><small>successful</small></div>
            <div><span>Volume</span><strong>{activity.volumeUsdc.toFixed(2)}</strong><small>mUSDC traded</small></div>
            <div><span>Swap fees</span><strong>{activity.swapFeesUsdc.toFixed(3)}</strong><small>2% of the volume shown</small></div>
          </div> : activityStalled
            ? <p className="receipt-loading">Live activity is unavailable right now — the public devnet RPC could not complete the read. No activity numbers are shown because none could be read; trades may fail until the endpoint recovers.</p>
            : <p className="receipt-loading">Reading pm-AMM activity from Solana…</p>}
          {activity && activity.traders === 0 && activity.swaps > 0 && (
            <p className="activity-note">Every swap on this market so far is ours — the market creator&rsquo;s or a wallet we created — so no outside wallet has traded it yet.</p>
          )}
          {activity && <p className="activity-note">PREDICT charges 2% on the mUSDC leg and splits it 50/50 between the protocol and the market creator. Every number above is derived from on-chain swap instructions.</p>}
          {trades && trades.length > 0 ? <div className="trade-tape">
            <div className="trade-tape-head"><span>RECENT TRADES</span><span>{trades.length} latest</span></div>
            <ul>
              {trades.slice(0, 6).map((trade, index) => <li key={`${trade.at}-${index}`}>
                <span className={`trade-side ${trade.label.startsWith("mUSDC") ? "is-buy" : "is-sell"}`}>{trade.label}</span>
                <span className="trade-size">{trade.size.toFixed(2)}</span>
                <span className="trade-wallet">{shortKey(trade.wallet)}{trade.ours ? " (ours)" : ""}</span>
                <span className="trade-time">{formatDate(Math.floor(new Date(trade.at).getTime() / 1000))}</span>
              </li>)}
            </ul>
            <p className="activity-note">Each row is one successful swap instruction decoded from chain, with its direction and input size.</p>
          </div> : null}
        </section>

        <LpPanel market={market} wallet={wallet} onChanged={onChanged} notify={notify} />

        <section className="issue-receipt">
          <div className="section-label"><Github size={16} /> GITHUB EVIDENCE</div>
          {issue ? <div className="issue-receipt-grid">
            <div><span>Issue state</span><strong className={issue.state === "closed" ? "text-yes" : "text-open"}>{issue.state.toUpperCase()}</strong></div>
            <div><span>Opened by</span><strong>@{issue.user?.login ?? "unknown"}</strong></div>
            <div><span>Last updated</span><strong>{formatDate(Math.floor(new Date(issue.updated_at).getTime() / 1000))}</strong></div>
            <a href={issue.html_url} target="_blank" rel="noreferrer">Open source issue <ExternalLink size={14} /></a>
          </div> : <p className="receipt-loading">{issueError || "Reading the public issue receipt…"}</p>}
        </section>

        {!market.state.resolved ? <ResolutionPanel market={market} client={wallet.client} publicKey={wallet.publicKey} onChanged={onChanged} /> : <section className="resolution-panel settled-proof">
          <span className="panel-kicker">VERIFIABLE SETTLEMENT</span><h3>The outcome is final on Solana.</h3>
          <p>The market account now records <strong>{market.state.winner?.toUpperCase()}</strong>. Winning outcome tokens can be redeemed for 1 mUSDC each.</p>
          <div className="proof-links"><a href={solscanAccountUrl(market.pda.toBase58(), "devnet")} target="_blank" rel="noreferrer">Market account <ExternalLink size={14} /></a><a href={issueUrl} target="_blank" rel="noreferrer">GitHub issue <ExternalLink size={14} /></a></div>
        </section>}

        <section className="chain-facts">
          <div><span>Market account</span><a href={solscanAccountUrl(market.pda.toBase58(), "devnet")} target="_blank" rel="noreferrer">{shortKey(market.pda.toBase58())} <ExternalLink size={12} /></a></div>
          <div><span>Resolution authority</span><strong>{shortKey(market.authority)}</strong></div>
          <div><span>Rule</span><code>deadline:{market.issue.owner}/{market.issue.repo}#{market.issue.number}</code></div>
        </section>
      </div>
      <TradePanel market={market} wallet={wallet} onChanged={onChanged} notify={notify} onTradingChange={setTrading} />
    </div>
  </main>;
}