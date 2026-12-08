import { ArrowRight, ArrowUpRight, Check, Github, Plus } from "lucide-react";
import { useState } from "react";
import type { DeadlineMarket, MarketSummary } from "../lib/markets";
import { formatCountdown } from "../lib/format";
import { formatDate } from "../lib/view";
import { marketRoute } from "../lib/route";
import type { PmAmmClient } from "@pm-amm/sdk";
import { TractionPanel } from "./TractionPanel";

type Filter = "open" | "resolved" | "all";

function MarketRow({ market }: { market: MarketSummary }) {
  const yes = market.price * 100;
  return <a className="market-row" href={marketRoute(market.id)}>
    <div className="market-identity">
      <span className="market-source"><Github size={14} /> {market.issue.owner}/{market.issue.repo}#{market.issue.number}</span>
      <h3>Will it close by {formatDate(market.endTs)}?</h3>
      <span className="market-id">MARKET #{market.id}</span>
    </div>
    <div className="market-probability">
      {market.resolved ? <span className={`result-badge ${market.winner}`}>
        {market.winner === "yes" ? <Check size={15} /> : null}{market.winner?.toUpperCase()} WON
      </span> : <>
        <strong>{yes.toFixed(0)}<small>%</small></strong>
        <span>YES</span>
      </>}
    </div>
    <div className="market-meter" aria-label={`${yes.toFixed(0)} percent YES`}>
      <div className="meter-labels"><span>YES {yes.toFixed(0)}%</span><span>NO {(100 - yes).toFixed(0)}%</span></div>
      <div className="meter-track"><span style={{ width: `${yes}%` }} /></div>
    </div>
    <div className="market-time">
      <span>{market.resolved ? "SETTLED" : market.expired ? "AWAITING RESOLUTION" : "TIME LEFT"}</span>
      <strong>{market.resolved ? formatDate(market.endTs) : formatCountdown(market.secondsLeft)}</strong>
    </div>
    <ArrowUpRight className="row-arrow" size={22} />
  </a>;
}

export function Home({ markets, summaries, stale, loading, onCreate, client }: {
  markets: DeadlineMarket[];
  summaries: MarketSummary[];
  stale: boolean;
  loading: boolean;
  onCreate: () => void;
  client: PmAmmClient | null;
}) {
  const [filter, setFilter] = useState<Filter>("open");
  const filtered = summaries.filter((market) => filter === "all" || (filter === "resolved" ? market.resolved : !market.resolved));
  const openCount = summaries.filter((market) => !market.resolved).length;
  return <main>
    <section className="home-intro">
      <div>
        <span className="eyebrow"><span className="live-dot" /> PREDICTION MARKETS FOR BUILDERS</span>
        <h1>Will it <em>ship?</em></h1>
      </div>
      <div className="intro-copy">
        <p>Turn public bounties and cross-team GitHub issues into markets. Price whether the work closes on time, with the issue&rsquo;s close/reopen history as evidence.</p>
        <a href="#how-it-works" onClick={(event) => { event.preventDefault(); document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>See how resolution works <ArrowRight size={16} /></a>
      </div>
    </section>

    <section className="judge-strip">
      <div className="judge-strip-lead">
        <span className="eyebrow">JUDGE PATH · 60 SECONDS</span>
        <h2>Trade a real external issue in two clicks.</h2>
        <p>Market #202847948557821 is built on PREDICT’s public issue #12—an issue we don’t control. Buy YES or NO with devnet mUSDC, then open the confirmed Solscan receipt.</p>
        <p className="judge-solana"><strong>Why Solana:</strong> public market state, instant pooled liquidity with no private registry, and cheap settlement—1 winning token redeems for 1 mUSDC on-chain.</p>
      </div>
      <ol className="judge-steps">
        <li><span>1</span><a href="#/market/202847948557821">Open the external demo market</a></li>
        <li><span>2</span><p>Buy YES or NO with 5–25 mUSDC through PREDICT’s pm-AMM</p></li>
        <li><span>3</span><p>Open the Solscan transaction and the GitHub issue it prices</p></li>
      </ol>
      <div className="judge-links">
        <a href="https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.3.0/deadline-demo-v3.mp4">Watch the 99s demo</a>
        <a href="https://github.com/xShadowxIQ/deadline-markets">Read the source</a>
        <a href="#why-pmamm" onClick={(event) => { event.preventDefault(); document.getElementById("why-pmamm")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Why the pm-AMM</a>
        <a href="#/simulate?issue=sparkfun-labs%2Fpm-amm%2312">Test the resolution rule</a>
        <a href="https://github.com/xShadowxIQ/deadline-markets/blob/main/JUDGING-SCORECARD.md">Criterion → evidence</a>
      </div>
    </section>

    <section className="market-board">
      <div className="board-toolbar">
        <div className="filter-tabs" role="tablist" aria-label="Market filter">
          {(["open", "resolved", "all"] as Filter[]).map((item) => <button key={item} role="tab" aria-selected={filter === item} onClick={() => setFilter(item)}>
            {item === "open" ? `Open ${openCount}` : item[0].toUpperCase() + item.slice(1)}
          </button>)}
        </div>
        <span className="chain-label">{stale ? "LAST KNOWN STATE · READING CHAIN" : "LIVE ON SOLANA DEVNET"}</span>
      </div>
      <div className="market-list">
        {loading && summaries.length === 0 ? <div className="empty-state"><span className="loader" /><p>Reading markets from Solana…</p></div> :
          filtered.length > 0 ? filtered.map((market) => <MarketRow key={market.id} market={market} />) :
          <div className="empty-state">
            <span className="empty-glyph">0/{summaries.length}</span>
            <h2>{summaries.length === 0 ? "The first deadline is yours." : `No ${filter} markets.`}</h2>
            <p>{summaries.length === 0 ? "Paste a GitHub issue. Seed the market. Ask your team what ships." : "Try another filter, or open a new market."}</p>
            <button className="button button-primary" onClick={onCreate}><Plus size={17} /> Create a market</button>
          </div>}
      </div>
    </section>

    <TractionPanel markets={markets} client={client} />

    <section className="resolution-section" id="how-it-works">
      <div className="resolution-lead">
        <span className="eyebrow">NO VIBES-BASED SETTLEMENT</span>
        <h2>The deadline is on-chain.<br />The evidence is on GitHub.</h2>
        <p>Every market carries its own resolution rule. No admin panel, hidden database, or ambiguous question. The creator still signs the outcome — the app proposes it, it cannot force it.</p>
      </div>
      <ol className="resolution-steps">
        <li><span>01</span><div><strong>Link the work</strong><p>A public issue URL becomes <code>deadline:owner/repo#issue</code> in the market account.</p></div></li>
        <li><span>02</span><div><strong>Trade the outcome</strong><p>PREDICT’s time-aware AMM provides instant YES/NO liquidity with test mUSDC.</p></div></li>
        <li><span>03</span><div><strong>Replay the evidence</strong><p>After expiry, GitHub close/reopen events propose the winner at the exact on-chain deadline. The creator still submits on-chain.</p></div></li>
      </ol>
    </section>

    <section className="pmamm-section" id="why-pmamm">
      <div className="resolution-lead">
        <span className="eyebrow">WHY THE pm-AMM · A CORE PART OF THE PRODUCT</span>
        <h2>Outcome tokens need an AMM<br />built for outcome tokens.</h2>
        <p>PREDICT’s pm-AMM prices binary outcome tokens with uniform loss-versus-rebalancing: an LP’s expected loss to arbitrage stays a constant fraction of pool value at any price. The dynamic schedule <code>Lₜ = L₀√(T−t)</code> withdraws liquidity as expiry nears, so expected pool value decays linearly instead of collapsing—and the withdrawn liquidity is released to LPs continuously.</p>
      </div>
      <div className="pmamm-grid">
        <div><strong>vs. order books</strong><p>Each market is one GitHub issue. An order book needs someone to quote the other side; the pm-AMM fills both sides instantly from pooled liquidity, so niche markets are tradable on day one.</p></div>
        <div><strong>vs. constant-product AMMs</strong><p>Uniswap-style curves are a poor fit for tokens that pay $1 or $0: LPs bleed value unevenly and are nearly guaranteed to lose everything at expiry.</p></div>
        <div><strong>vs. LMSR</strong><p>Hanson-style scoring rules price a state from a scalar pool; they don’t give binary outcome tokens continuous two-sided LP liquidity that returns withdrawn liquidity to LPs while the market runs.</p></div>
        <div><strong>vs. parimutuel</strong><p>Parimutuel needs stakes pooled and odds equalized at settlement; pm-AMM markets trade continuously, settle 1 winning token = 1 USDC, and check vault solvency on every swap.</p></div>
      </div>
      <p className="pmamm-foot">What we use from PREDICT: <code>createMarket</code> · exact time-aware quote · swap with a 1% slippage bound · <code>resolve</code> · <code>claim</code> — 34 instructions, 266 tests, same program ID on devnet and mainnet. <a href="https://predict-pm-amm.dev/" target="_blank" rel="noreferrer">Read the pm-AMM docs</a>.</p>
      <p className="pmamm-caveat">Model caveat, stated plainly: the pm-AMM paper notes it is optimal for random-walk-like scores and less so for one-off surprises. We use it for its liquidity and LVR properties on binary markets with deterministic, verifiable resolution—not because a deadline close is a perfect random walk.</p>
    </section>
  </main>;
}