import { ArrowDownLeft, ArrowUpRight, Check, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { solscanTxUrl } from "@pm-amm/sdk";
import type { DeadlineMarket } from "../lib/markets";
import { ImpactTable } from "./ImpactTable";
import { minOutput, quoteSwap } from "../lib/pm-amm-helpers";
import { friendlyError, tokens } from "../lib/view";
import { waitForConfirmation } from "../lib/confirmation";
import type { useBurnerWallet } from "../hooks/useBurnerWallet";

type Wallet = ReturnType<typeof useBurnerWallet>;
type Side = "yes" | "no";
type Mode = "buy" | "sell";

export function TradePanel({ market, wallet, onChanged, notify, onTradingChange }: {
  market: DeadlineMarket;
  wallet: Wallet;
  onChanged: () => Promise<void>;
  notify: (message: string, tone?: "success" | "error") => void;
  /** Lets the page pause its background chain reads while a trade is in flight. */
  onTradingChange?: (busy: boolean) => void;
}) {
  const [side, setSide] = useState<Side>("yes");
  const [mode, setMode] = useState<Mode>("buy");
  const [amount, setAmount] = useState("10");
  const [positions, setPositions] = useState({ yes: 0, no: 0 });
  /** Which sides we could read: a failed read is unknown, not zero. */
  const [knownSides, setKnownSides] = useState({ yes: false, no: false });
  const [loading, setLoading] = useState(false);
  const [lastTx, setLastTx] = useState("");
  const [error, setError] = useState("");
  const { client, publicKey, connection } = wallet;

  const refreshPositions = useCallback(async () => {
    if (!publicKey) return;
    // null = "we could not read it", which is NOT the same as zero.
    const balance = async (mint: typeof market.account.yesMint): Promise<number | null> => {
      try {
        const ata = getAssociatedTokenAddressSync(mint, publicKey);
        const result = await connection.getTokenAccountBalance(ata);
        return Number(result.value.amount);
      } catch (error) {
        // No token account yet means a real zero balance; anything else is an
        // unknown we must not report as zero.
        const message = String((error as Error)?.message ?? error);
        if (/could not find account|Account does not exist/i.test(message)) return 0;
        return null;
      }
    };
    const [yes, no] = await Promise.all([
      balance(market.account.yesMint),
      balance(market.account.noMint),
    ]);
    setPositions({ yes: yes ?? 0, no: no ?? 0 });
    // Track each side separately: a failed NO read must not erase the YES
    // balance we do know.
    setKnownSides({ yes: yes !== null, no: no !== null });
  }, [connection, market.account.yesMint, market.account.noMint, publicKey]);

  useEffect(() => { void refreshPositions(); }, [refreshPositions, market.state.resolved]);

  const rawAmount = Math.floor(Number(amount) * 1_000_000);
  const direction = mode === "buy"
    ? side === "yes" ? "usdcToYes" as const : "usdcToNo" as const
    : side === "yes" ? "yesToUsdc" as const : "noToUsdc" as const;
  // The pool decays with time (L_eff shrinks), so a quote memoized on the
  // account alone would freeze while the chain moves on. Re-quote every 30
  // seconds; the app's own footnote says the number is re-quoted when you sign.
  const timeBucket = Math.floor(Date.now() / 30_000);
  const quote = useMemo(() => {
    if (!Number.isFinite(rawAmount) || rawAmount <= 0 || market.state.expired || market.state.resolved) return null;
    try { return quoteSwap(market.account, direction, rawAmount); } catch { return null; }
  }, [direction, market.account, market.state.expired, market.state.resolved, rawAmount, timeBucket]);
  const balanceKnown = knownSides[side];
  const balanceError = mode === "sell" && balanceKnown && rawAmount > positions[side];

  const trade = async () => {
    if (!client || !quote || rawAmount <= 0 || balanceError) return;
    setLoading(true);
    setError("");
    onTradingChange?.(true);
    try {
      // First trade funds the burner wallet; browsing never does.
      const needed = mode === "buy" ? Math.max(rawAmount / 1e6, 0) : 0;
      const funded = await wallet.fundIfNeeded(needed);
      if (!funded) {
        setError("Your test wallet could not be funded. Use the banner above to retry, or copy the address and fund it from the devnet faucets.");
        return;
      }
      // Funding can take seconds, and so can any pause before the click. Re-read
      // the market and quote again so the 1% slippage bound matches the price
      // we actually send at, instead of the one shown on screen.
      let finalQuote = quote;
      try {
        const account = await client.fetchMarket(market.pda);
        if (account) finalQuote = quoteSwap(account, direction, rawAmount);
      } catch {
        // Keep the displayed quote if the re-read fails; the swap still carries
        // its slippage bound.
      }
      const signature = await client.send.swap(market.pda, direction, rawAmount, minOutput(finalQuote));
      setLastTx(signature);
      notify(`${mode === "buy" ? "Bought" : "Sold"} ${side.toUpperCase()} · transaction confirmed`);
      await Promise.all([onChanged(), refreshPositions(), wallet.refresh()]);
    } catch (caught) {
      // The SDK gives up after 30 seconds; on a throttled public RPC that can
      // be too early. Look the transaction up ourselves before telling the
      // visitor it failed - and show the FULL signature so it can be checked.
      const signature = (caught as { signature?: string })?.signature
        ?? /([1-9A-HJ-NP-Za-km-z]{80,90})/.exec(String((caught as Error)?.message ?? ""))?.[1]
        ?? null;
      const landed = signature ? await waitForConfirmation(client.connection, signature) : false;
      if (landed && signature) {
        setLastTx(signature);
        notify(`${mode === "buy" ? "Bought" : "Sold"} ${side.toUpperCase()} · transaction confirmed`);
        await Promise.all([onChanged(), refreshPositions(), wallet.refresh()]);
      } else {
        setError(signature
          ? `The transaction was sent but not confirmed yet (the public devnet RPC is slow). Signature: ${signature}. Check it in the explorer before trying again - do not send a second trade.`
          : friendlyError(caught));
      }
    } finally { setLoading(false); onTradingChange?.(false); }
  };

  const claim = async () => {
    if (!client) return;
    onTradingChange?.(true);
    setLoading(true);
    setError("");
    try {
      const signature = await client.send.claimWinnings(market.pda);
      setLastTx(signature);
      notify("Winnings claimed · mUSDC is back in your wallet");
      await Promise.all([onChanged(), refreshPositions(), wallet.refresh()]);
    } catch (caught) { setError(friendlyError(caught)); }
    finally { setLoading(false); onTradingChange?.(false); }
  };

  if (market.state.resolved) {
    const won = market.state.winner === "yes" ? positions.yes : positions.no;
    return <aside className="trade-panel settlement-panel">
      <span className="panel-kicker">MARKET SETTLED</span>
      <div className={`settlement-outcome ${market.state.winner}`}>
        <Check size={25} /><strong>{market.state.winner?.toUpperCase()}</strong><span>won this market</span>
      </div>
      <div className="position-lines">
        <div><span>Your YES tokens</span><strong>{knownSides.yes ? tokens(positions.yes) : "—"}</strong></div>
        <div><span>Your NO tokens</span><strong>{knownSides.no ? tokens(positions.no) : "—"}</strong></div>
        <div className="payout-line"><span>Claimable value</span><strong>{knownSides[market.state.winner === "yes" ? "yes" : "no"] ? `${tokens(won)} mUSDC` : "unknown"}</strong></div>
      </div>
      {!(knownSides.yes && knownSides.no)
        ? <p className="muted-note">We could not read every token balance just now, so the claim button is hidden rather than showing a wrong amount.
          <button className="button button-quiet" onClick={() => void refreshPositions()} disabled={loading}>Retry reading my balance</button></p>
        : positions.yes + positions.no > 0 ? <button className="button button-primary button-full" onClick={claim} disabled={loading || !client}>
          {loading ? <span className="button-loader" /> : <ArrowDownLeft size={17} />} Claim winnings
        </button> : <p className="muted-note">This wallet has no outcome tokens in the market.</p>}
      {error && <p className="form-error">{error}</p>}
      {lastTx && <a className="tx-link" href={solscanTxUrl(lastTx, "devnet")} target="_blank" rel="noreferrer">View claim on Solscan <ExternalLink size={14} /></a>}
    </aside>;
  }

  return <aside className="trade-panel">
    <div className="trade-heading"><span className="panel-kicker">TRADE THE OUTCOME</span><div className="mini-tabs"><button className={mode === "buy" ? "active" : ""} onClick={() => setMode("buy")}>Buy</button><button className={mode === "sell" ? "active" : ""} onClick={() => setMode("sell")}>Sell</button></div></div>
    <div className="side-picker">
      <button className={`side-yes ${side === "yes" ? "selected" : ""}`} onClick={() => setSide("yes")}><span>YES</span><strong>{(market.state.price * 100).toFixed(0)}¢</strong></button>
      <button className={`side-no ${side === "no" ? "selected" : ""}`} onClick={() => setSide("no")}><span>NO</span><strong>{((1 - market.state.price) * 100).toFixed(0)}¢</strong></button>
    </div>
    <label className="trade-amount-label">{mode === "buy" ? "YOU PAY" : "YOU SELL"}</label>
    <div className="trade-amount"><input aria-label="Trade amount" type="number" min="0" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} /><span>{mode === "buy" ? "mUSDC" : side.toUpperCase()}</span></div>
    <div className="amount-presets">
      {(mode === "buy" ? [5, 10, 25] : [1, 5, 10]).map((value) => <button key={value} onClick={() => setAmount(String(value))}>{value}</button>)}
      {mode === "sell" && <button onClick={() => setAmount(String(positions[side] / 1_000_000))}>MAX</button>}
    </div>
    <div className="quote-box">
      <div><span>You receive</span><strong>{quote ? tokens(quote.out) : "—"} {mode === "buy" ? side.toUpperCase() : "mUSDC"}</strong></div>
      <div><span>pm-AMM swap fee</span><span>{quote ? `${tokens(quote.fee)} mUSDC` : "—"}</span></div>
      <div><span>Minimum received · 1% slippage</span><span>{quote ? tokens(minOutput(quote)) : "—"}</span></div>
      <div className="quote-footnote"><span>Re-quoted when you sign — the pool moves as liquidity decays, so the floor you get is the one from your confirmation.</span></div>
      {mode === "buy" && quote && <div className="potential-payout"><span>If {side.toUpperCase()} wins</span><span>{tokens(quote.out)} mUSDC payout</span></div>}
    {wallet.status === "unfunded" && <p className="muted-note">Your temporary test wallet funds itself from the devnet faucet when you trade — usually a few seconds, when that faucet is up. If it refuses, the banner names the way forward.</p>}
    {wallet.status === "wallet-changed" && <p className="form-error" role="alert">Your wallet changed account. Connect again, or switch back to the temporary burner wallet — we will not trade with a different wallet without asking.</p>}
    </div>
    {balanceError && <p className="form-error">You only hold {tokens(positions[side])} {side.toUpperCase()} tokens.</p>}
    {mode === "sell" && !balanceKnown && <p className="muted-note">We could not read your {side.toUpperCase()} balance just now, so the sell amount is unchecked — the transaction itself will refuse it if it is too large.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className={`button button-full ${side === "yes" ? "button-primary" : "button-no"}`} onClick={trade} disabled={loading || !client || !quote || rawAmount <= 0 || balanceError || market.state.expired}>
      {loading ? <span className="button-loader" /> : <ArrowUpRight size={17} />}{market.state.expired ? "Market ended" : `${mode === "buy" ? "Buy" : "Sell"} ${side.toUpperCase()}`}
    </button>
    <ImpactTable market={market} direction={direction} />
    <p className="trade-disclaimer">Exact pm-AMM quote · 2% fee on the mUSDC leg · devnet funds only</p>
    {lastTx && <a className="tx-link" href={solscanTxUrl(lastTx, "devnet")} target="_blank" rel="noreferrer">Last transaction <ExternalLink size={14} /></a>}
    {(positions.yes > 0 || positions.no > 0) && <div className="wallet-position"><span>YOUR POSITION</span><div>{tokens(positions.yes)} YES · {tokens(positions.no)} NO</div></div>}
  </aside>;
}
