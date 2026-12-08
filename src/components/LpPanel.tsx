import { useCallback, useEffect, useMemo, useState } from "react";
import { BN } from "@anchor-lang/core";
import { solscanTxUrl } from "@pm-amm/sdk";
import { i80f48ToNumber } from "@pm-amm/sdk/math";
import { ExternalLink, Info, Waves } from "lucide-react";
import type { DeadlineMarket } from "../lib/markets";
import { buildLpView } from "../lib/lp";
import type { LpPositionSnapshot } from "../lib/lp";
import { friendlyError } from "../lib/view";
import type { useBurnerWallet } from "../hooks/useBurnerWallet";

type Wallet = ReturnType<typeof useBurnerWallet>;

export function LpPanel({ market, wallet, onChanged, notify }: {
  market: DeadlineMarket;
  wallet: Wallet;
  onChanged: () => Promise<void>;
  notify: (message: string, tone?: "success" | "error") => void;
}) {
  const { client, publicKey } = wallet;
  const [position, setPosition] = useState<LpPositionSnapshot | null>(null);
  const [rawShares, setRawShares] = useState("");
  const [amount, setAmount] = useState("10");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [lastTx, setLastTx] = useState("");

  const refresh = useCallback(async () => {
    if (!client || !publicKey) return;
    try {
      const lp = await client.fetchLpPosition(market.pda, publicKey);
      if (!lp) { setPosition(null); setRawShares(""); return; }
      setPosition({
        sharesRaw: i80f48ToNumber(lp.shares),
        collateralDepositedRaw: Number(lp.collateralDeposited.toString()),
        excessYesRaw: Number((lp.excessYes ?? { toString: () => "0" }).toString()),
        excessNoRaw: Number((lp.excessNo ?? { toString: () => "0" }).toString()),
      });
      setRawShares(lp.shares.toString());
    } catch {
      setPosition(null);
      setRawShares("");
    }
  }, [client, publicKey, market.pda]);

  useEffect(() => { void refresh(); }, [refresh, market.state.price]);

  const view = useMemo(() => buildLpView({
    price: market.state.price,
    lEff: market.state.lEff,
    lZero: i80f48ToNumber(market.account.lZero),
    totalSharesRaw: i80f48ToNumber(market.account.totalLpShares),
    endTs: market.account.endTs.toNumber(),
    now: Math.floor(Date.now() / 1000),
    position,
    amountHuman: Number(amount) || 0,
  }), [market.state.price, market.state.lEff, market.account, position, amount]);

  const run = async (label: string, action: () => Promise<string>) => {
    if (!client) return;
    setBusy(label);
    setError("");
    try {
      // Any action needs a wallet that can pay a fee: fund on demand, exactly
      // like the trade path does.
      if (typeof wallet.fundIfNeeded === "function") {
        const funded = await wallet.fundIfNeeded();
        if (!funded) {
          setError("Your test wallet could not be funded. Use the banner above to retry, or copy the address and fund it from the devnet faucets.");
          return;
        }
      }
      const signature = await action();
      setLastTx(signature);
      notify(`${label} confirmed on Solana`);
      await Promise.all([refresh(), onChanged()]);
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy("");
    }
  };

  const deposit = () => run("Deposit", () => client!.send.depositLiquidity(market.pda, Number(amount)));
  const withdraw = () => run("Withdraw", () => client!.send.withdrawLiquidity(market.pda, new BN(rawShares)));
  const claimResiduals = () => run("Claim residuals", () => client!.send.claimLpResiduals(market.pda));
  const accrue = () => run("Accrue", () => client!.send.accrue(market.pda));

  const expired = market.state.expired || market.state.resolved;

  return <section className="lp-panel">
    <div className="section-label"><Waves size={15} /> PROVIDE LIQUIDITY · pm-AMM LP</div>
    <div className="lp-overview">
      <div><span>Pool value</span><strong>{view.poolValueUsdc.toFixed(2)}</strong><small>mUSDC</small></div>
      <div><span>Expected daily LVR</span><strong>{view.expectedDailyLvrUsdc.toFixed(3)}</strong><small>mUSDC</small></div>
      <div><span>LP shares</span><strong>{view.totalShares.toFixed(2)}</strong><small>issued</small></div>
      <div><span>Time left</span><strong>{Math.floor(view.remainingSecs / 3600)}h</strong><small>to expiry</small></div>
    </div>

    <div className="lp-economics">
      <p><strong>Where LP return comes from:</strong> the <code>dC_t</code> mechanism—as <code>L_eff</code> decays with <code>√(T−t)</code>, liquidity that traders withdraw is released continuously to the LPs still in the pool. The 2% swap fee on the mUSDC leg is a separate flow: half to the protocol, half to the market creator.</p>
      <p><strong>Why the pm-AMM:</strong> arbitrage loss (LVR) is uniform across price and time, so LP loss is not concentrated at the tails. Under the paper’s random-walk assumption expected terminal wealth is about half the deposit; a single market can do better or worse.</p>
      <p><Info size={13} /> Accrual is permissionless: anyone can trigger the release of withdrawn liquidity as the pool decays.</p>
    </div>

    {position && position.sharesRaw > 0 ? <div className="lp-position">
      <div className="section-label">YOUR LP POSITION</div>
      <div className="lp-position-grid">
        <div><span>Deposited</span><strong>{view.depositedUsdc.toFixed(2)}</strong><small>mUSDC</small></div>
        <div><span>Pool share</span><strong>{view.myPoolSharePct.toFixed(2)}%</strong><small>of L_eff</small></div>
        <div><span>Pending residuals</span><strong>{view.pendingResidualsUsdc.toFixed(3)}</strong><small>mUSDC</small></div>
        <div><span>Shares</span><strong>{view.myShares.toFixed(2)}</strong><small>LP</small></div>
      </div>
      <div className="lp-actions">
        <button className="button" onClick={claimResiduals} disabled={Boolean(busy) || !client || view.pendingResidualsUsdc <= 0}><Waves size={15} />{busy === "Claim residuals" ? "Claiming…" : "Claim residuals"}</button>
        <button className="button button-no" onClick={withdraw} disabled={Boolean(busy) || !client || !rawShares}><Waves size={15} />{busy === "Withdraw" ? "Withdrawing…" : "Withdraw all"}</button>
      </div>
    </div> : null}

    {!market.state.resolved && <div className="lp-actions lp-actions-global">
      <button className="button" onClick={accrue} disabled={Boolean(busy) || !client}><Waves size={15} />{busy === "Accrue" ? "Accruing…" : "Accrue dC_t"}</button>
      <span className="lp-hint"><Info size={13} /> Permissionless: anyone can trigger the release of withdrawn liquidity as the pool decays.</span>
    </div>}

    <div className="lp-deposit">
      <div className="section-label">ADD LIQUIDITY</div>
      <div className="lp-deposit-row">
        <input aria-label="Liquidity amount" type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} />
        <span>mUSDC</span>
        <button className="button button-primary" onClick={deposit} disabled={Boolean(busy) || !client || !Number(amount) || expired}>
          {busy === "Deposit" ? <span className="button-loader" /> : <Waves size={16} />}{expired ? "Market ended" : "Add liquidity"}
        </button>
      </div>
      {Number(amount) > 0 && !expired ? <div className="lp-quote">
        <span>Shares received <strong>{view.simulatedShares.toFixed(2)}</strong></span>
        <span>Pool share after <strong>{view.simulatedPoolSharePct.toFixed(2)}%</strong></span>
        <span>Expected at expiry <strong>~{view.expectedAtExpiryUsdc.toFixed(2)} mUSDC</strong></span>
      </div> : null}
    </div>

    {error && <p className="form-error" role="alert">{error}</p>}
    {lastTx && <a className="tx-link" href={solscanTxUrl(lastTx, "devnet")} target="_blank" rel="noreferrer">Last LP transaction <ExternalLink size={14} /></a>}
  </section>;
}
