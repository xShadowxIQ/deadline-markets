import { ArrowRight, ArrowUpRight, Check, Github, Plus } from "lucide-react";
import { useState } from "react";
import type { DeadlineMarket } from "../lib/markets";
import { formatCountdown } from "../lib/format";
import { formatDate } from "../lib/view";
import { marketRoute } from "../lib/route";

type Filter = "open" | "resolved" | "all";

function MarketRow({ market }: { market: DeadlineMarket }) {
  const yes = market.state.price * 100;
  return <a className="market-row" href={marketRoute(market.id)}>
    <div className="market-identity">
      <span className="market-source"><Github size={14} /> {market.issue.owner}/{market.issue.repo}#{market.issue.number}</span>
      <h3>Will it close by {formatDate(market.endTs)}?</h3>
      <span className="market-id">MARKET #{market.id}</span>
    </div>
    <div className="market-probability">
      {market.state.resolved ? <span className={`result-badge ${market.state.winner}`}>
        {market.state.winner === "yes" ? <Check size={15} /> : null}{market.state.winner?.toUpperCase()} WON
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
      <span>{market.state.resolved ? "SETTLED" : market.state.expired ? "AWAITING RESOLUTION" : "TIME LEFT"}</span>
      <strong>{market.state.resolved ? formatDate(market.endTs) : formatCountdown(market.state.secondsLeft)}</strong>
    </div>
    <ArrowUpRight className="row-arrow" size={22} />
  </a>;
}

export function Home({ markets, loading, onCreate }: { markets: DeadlineMarket[]; loading: boolean; onCreate: () => void }) {
  const [filter, setFilter] = useState<Filter>("open");
  const filtered = markets.filter((market) => filter === "all" || (filter === "resolved" ? market.state.resolved : !market.state.resolved));
  const openCount = markets.filter((market) => !market.state.resolved).length;
  return <main>
    <section className="home-intro">
      <div>
        <span className="eyebrow"><span className="live-dot" /> PREDICTION MARKETS FOR BUILDERS</span>
        <h1>Will it <em>ship?</em></h1>
      </div>
      <div className="intro-copy">
        <p>Turn public bounties and cross-team GitHub issues into markets. Price whether the work closes on time, with the full event history as evidence.</p>
        <a href="#how-it-works">See how resolution works <ArrowRight size={16} /></a>
      </div>
    </section>

    <section className="market-board">
      <div className="board-toolbar">
        <div className="filter-tabs" role="tablist" aria-label="Market filter">
          {(["open", "resolved", "all"] as Filter[]).map((item) => <button key={item} role="tab" aria-selected={filter === item} onClick={() => setFilter(item)}>
            {item === "open" ? `Open ${openCount}` : item[0].toUpperCase() + item.slice(1)}
          </button>)}
        </div>
        <span className="chain-label">LIVE ON SOLANA DEVNET</span>
      </div>
      <div className="market-list">
        {loading && markets.length === 0 ? <div className="empty-state"><span className="loader" /><p>Reading markets from Solana…</p></div> :
          filtered.length > 0 ? filtered.map((market) => <MarketRow key={market.id} market={market} />) :
          <div className="empty-state">
            <span className="empty-glyph">0/{markets.length}</span>
            <h2>{markets.length === 0 ? "The first deadline is yours." : `No ${filter} markets.`}</h2>
            <p>{markets.length === 0 ? "Paste a GitHub issue. Seed the market. Ask your team what ships." : "Try another filter, or open a new market."}</p>
            <button className="button button-primary" onClick={onCreate}><Plus size={17} /> Create a market</button>
          </div>}
      </div>
    </section>

    <section className="resolution-section" id="how-it-works">
      <div className="resolution-lead">
        <span className="eyebrow">NO VIBES-BASED SETTLEMENT</span>
        <h2>The deadline is on-chain.<br />The receipt is on GitHub.</h2>
        <p>Every market carries its own resolution rule. No admin panel, hidden database, or ambiguous question.</p>
      </div>
      <ol className="resolution-steps">
        <li><span>01</span><div><strong>Link the work</strong><p>A public issue URL becomes <code>deadline:owner/repo#issue</code> in the market account.</p></div></li>
        <li><span>02</span><div><strong>Trade the outcome</strong><p>PREDICT’s time-aware AMM provides instant YES/NO liquidity with test mUSDC.</p></div></li>
        <li><span>03</span><div><strong>Replay the evidence</strong><p>After expiry, GitHub close/reopen events propose the winner at the exact on-chain deadline. The creator still submits on-chain.</p></div></li>
      </ol>
    </section>
  </main>;
}
