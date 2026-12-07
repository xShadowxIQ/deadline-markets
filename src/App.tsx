import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PmAmmClient } from "@pm-amm/sdk";
import { useBurnerWallet } from "./hooks/useBurnerWallet";
import { DEVNET } from "./lib/burner";
import { withRetries } from "./lib/async";
import { formatDate, friendlyError } from "./lib/view";
import {
  fetchDeadlineMarkets,
  fetchPublishedMarketPdas,
  fetchPublishedSummaries,
  readCachedMarketPdas,
  toSummary,
  writeCachedMarketPdas,
} from "./lib/markets";
import type { MarketSummary } from "./lib/markets";
import type { DeadlineMarket } from "./lib/markets";
import { marketState } from "./lib/pm-amm-helpers";
import { marketRoute, readRoute } from "./lib/route";
import type { Route } from "./lib/route";
import { Home } from "./components/Home";
import { MarketDetail } from "./components/MarketDetail";
import { CreateMarket } from "./components/CreateMarket";
import { Footer, FundingBanner, Header, Toast } from "./components/Shell";
import { RuleSimulator } from "./components/RuleSimulator";

export default function App() {
  const wallet = useBurnerWallet();
  const [markets, setMarkets] = useState<DeadlineMarket[]>([]);
  const [publishedSummaries, setPublishedSummaries] = useState<MarketSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  /** When the chain was last read successfully (for the freshness label). */
  const [lastLiveAt, setLastLiveAt] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [createPrefill, setCreatePrefill] = useState<string | undefined>(undefined);
  const [route, setRoute] = useState<Route>(() => readRoute());
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);
  const fetching = useRef(false);
  const readClient = useMemo(() => PmAmmClient.readOnly(wallet.connection, DEVNET.programId, DEVNET.usdcMint), [wallet.connection]);

  const refreshMarkets = useCallback(async (options: { knownPdas?: string[]; cacheResult?: boolean } = {}) => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      // A throttled public RPC is transient: retry before showing an error.
      const result = await withRetries(
        () => fetchDeadlineMarkets(readClient, options.knownPdas),
        3,
        8_000,
      );
      setMarkets(result);
      setLoadError("");
      setLastLiveAt(Date.now());
      if (options.cacheResult !== false && result.length > 0) {
        writeCachedMarketPdas(result.map((market) => market.pda.toBase58()));
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
      fetching.current = false;
    }
  }, [readClient]);

  useEffect(() => {
    // Fast path: our own published index (/markets.json) is a static file, so
    // the board can render from it with light per-account reads. Then the
    // cached PDAs, then a full program scan in the background.
    const cached = readCachedMarketPdas();
    void (async () => {
      const published = await fetchPublishedMarketPdas();
      const known = published ?? cached ?? undefined;
      if (known) await refreshMarkets({ knownPdas: known, cacheResult: false });
      await refreshMarkets({ knownPdas: known });
    })();
    // The published index is also the board's fallback: it renders the board
    // even when the public RPC is busy.
    void fetchPublishedSummaries().then((summaries) => {
      if (summaries.length > 0) setPublishedSummaries(summaries);
    });
    let ticks = 0;
    const poll = window.setInterval(() => {
      if (document.hidden) return;
      ticks += 1;
      const known = readCachedMarketPdas();
      void refreshMarkets({ knownPdas: known ?? undefined, cacheResult: false });
      if (ticks % 10 === 0) void refreshMarkets({ knownPdas: undefined, cacheResult: true });
    }, 30_000);
    return () => window.clearInterval(poll);
  }, [refreshMarkets]);

  useEffect(() => {
    const clock = window.setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      setMarkets((current) => current.map((market) => ({ ...market, state: marketState(market.account, now) })));
    }, 1000);
    return () => window.clearInterval(clock);
  }, []);

  useEffect(() => {
    const change = () => { setRoute(readRoute()); window.scrollTo({ top: 0, behavior: "instant" }); };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);

  const notify = useCallback((message: string, tone: "success" | "error" = "success") => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  // A route change (browser Back, a market link) must not leave the create
  // dialog open on top of the new page.
  useEffect(() => {
    setCreating(false);
    setCreatePrefill(undefined);
  }, [route]);

  const selected = route.view === "market" ? markets.find((market) => market.id === route.id) : null;
  const liveSummaries = markets.map((market) => toSummary(market));
  const publishedSummary = route.view === "market" ? publishedSummaries.find((entry) => entry.id === route.id) : undefined;
  const summaries = liveSummaries.length > 0 ? liveSummaries : publishedSummaries;
  // The board is "live" only when the chain was actually read recently; after
  // a failed refresh the rows are the last known state, and must say so.
  const boardIsFresh = lastLiveAt !== null && Date.now() - lastLiveAt < 90_000;
  const staleBoard = (liveSummaries.length === 0 && publishedSummaries.length > 0) || (!boardIsFresh && loadError !== "");
  const created = async (id: string) => {
    setCreating(false);
    notify("Market created with real devnet liquidity");
    window.location.hash = marketRoute(id);
    await refreshMarkets({ cacheResult: true });
  };

  return <div className="app-shell">
    <Header
      onCreate={() => setCreating(true)}
      wallet={wallet.publicKey?.toBase58() ?? null}
      balance={wallet.balances?.usdc ?? null}
      status={wallet.status}
      canConnectWallet={wallet.externalAvailable}
      connectedWallet={Boolean(wallet.externalAddress)}
      onConnectWallet={() => void wallet.connectExternalWallet()}
      onDisconnectWallet={wallet.disconnectExternalWallet}
    />
    {wallet.status === "unfunded" && (
      <div className="funding-strip">
        <span>Your temporary devnet test wallet is not funded yet — your first trade funds it automatically from the faucet.</span>
        <button className="button button-small" onClick={() => void wallet.retryFunding()}>Fund my test wallet now</button>
      </div>
    )}
    {((wallet.status === "error" || wallet.status === "funding") && wallet.error) ? (
      <FundingBanner
        message={wallet.error ?? ""}
        address={wallet.publicKey?.toBase58() ?? null}
        retrying={wallet.status === "funding"}
        onRetry={wallet.retryFunding}
      />
    ) : null}
    {loadError && markets.length === 0 && !loading && <div className="network-banner">Solana read failed: {friendlyError(loadError)}<button onClick={() => { setLoading(true); void refreshMarkets(); }}>Retry</button></div>}
    {route.view === "home" ? <Home
      markets={markets}
      summaries={summaries}
      stale={staleBoard}
      loading={loading}
      onCreate={() => setCreating(true)}
      client={readClient}
    /> :
      route.view === "simulate" ? <main className="simulator-page"><RuleSimulator onCreateMarket={(issueUrl) => { setCreatePrefill(issueUrl); setCreating(true); }} /></main> :
      selected ? <MarketDetail market={selected} wallet={wallet} onChanged={refreshMarkets} notify={notify} /> :
      <main className="not-found"><span className="eyebrow">MARKET #{route.id}</span>
        <h1>{loading ? "Reading the market…" : loadError ? "The devnet RPC is busy." : "Market not found."}</h1>
        {publishedSummary && <div className="not-found-summary">
          <span className="market-source">{publishedSummary.issue.owner}/{publishedSummary.issue.repo}#{publishedSummary.issue.number}</span>
          <h2>Will it close by {formatDate(publishedSummary.endTs)}?</h2>
          <p>
            {publishedSummary.resolved
              ? `Settled — ${publishedSummary.winner?.toUpperCase()} won.`
              : `YES ${Math.round(publishedSummary.price * 100)}¢ · NO ${Math.round((1 - publishedSummary.price) * 100)}¢`}
            {" "}These are the last published figures; live pricing and trading need a chain read.
          </p>
          <div className="resolution-rule">
            <span>RESOLUTION RULE (CARRIED ON-CHAIN IN THE MARKET NAME)</span>
            <p>YES if the issue’s last close/reopen transition at the deadline is closed. Otherwise NO. GitHub timestamps at the deadline count.</p>
          </div>
          <div className="resolution-limitations">
            <p><strong>Trust boundary:</strong> the UI proposes the GitHub result, but cannot stop the creator submitting something else on-chain through another client. Verify the submitted outcome, not just this evidence check.</p>
            <p>If the creator never resolves, this market stays unsettled; V1 has no dispute or timeout path.</p>
          </div>
          <div className="not-found-links">
            <a href={publishedSummary.issue.url ?? `https://github.com/${publishedSummary.issue.owner}/${publishedSummary.issue.repo}/issues/${publishedSummary.issue.number}`} target="_blank" rel="noreferrer">Open the GitHub issue</a>
            <a href={`https://solscan.io/account/${publishedSummary.pda}?cluster=devnet`} target="_blank" rel="noreferrer">Open the market on Solscan</a>
          </div>
        </div>}
        <p>{loading
          ? "Looking for its public rule on Solana."
          : loadError
            ? "We could not read this market from Solana just now. The market itself is untouched — retry in a moment."
            : "It may use another application's rule format, or the link is incorrect."}</p>
        {loadError
          ? <button className="button button-primary" onClick={() => { setLoading(true); void refreshMarkets({ cacheResult: true }); }}>Retry reading from Solana</button>
          : <a className="button button-primary" href="#/">Back to markets</a>}
      </main>}
    <Footer />
    {creating && <CreateMarket client={wallet.client} fund={wallet.fundIfNeeded} solBalance={wallet.balances?.sol ?? null} initialIssueUrl={createPrefill} onClose={() => { setCreating(false); setCreatePrefill(undefined); }} onCreated={created} />}
    {toast && <Toast tone={toast.tone}>{toast.message}</Toast>}
  </div>;
}
