import { Github, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { shortKey } from "../lib/view";

export function Logo() {
  return <a className="brand" href="#/" aria-label="Deadline home">
    <span className="brand-mark">D</span>
    <span>DEADLINE</span>
  </a>;
}

export function Header({ onCreate, wallet, balance, status, canConnectWallet, onConnectWallet, connectedWallet, onDisconnectWallet }: {
  onCreate: () => void;
  wallet: string | null;
  balance: number | null;
  status: string;
  /** True when the visitor has a browser wallet we could use instead. */
  canConnectWallet?: boolean;
  onConnectWallet?: () => void;
  /** True when a visitor's own wallet is in use (not the burner). */
  connectedWallet?: boolean;
  onDisconnectWallet?: () => void;
}) {
  return <header className="site-header">
    <Logo />
    <div className="header-actions">
      <a className="icon-link" href="https://github.com/xShadowxIQ/deadline-markets" target="_blank" rel="noreferrer" aria-label="Source code">
        <Github size={19} />
      </a>
      <div className={`wallet-pill ${status === "ready" ? "is-ready" : ""}`} title={connectedWallet ? "Your own Solana devnet wallet" : "Temporary browser wallet on Solana devnet"}>
        <Wallet size={15} />
        <span>{wallet ? shortKey(wallet) : "Preparing wallet"}</span>
        {balance !== null && <strong>{balance.toFixed(1)} mUSDC</strong>}
      </div>
      {connectedWallet
        ? <button className="wallet-connect" onClick={onDisconnectWallet} title="Switch back to the temporary burner wallet">Use burner wallet</button>
        : canConnectWallet && <button className="wallet-connect" onClick={onConnectWallet} title="Use your own Solana devnet wallet instead of the temporary one">Connect wallet</button>}
      <button className="button button-primary create-top" onClick={onCreate} aria-label="New market" title="New market"><Plus size={17} /><span className="create-top-label"> New market</span></button>
    </div>
  </header>;
}

export function FundingBanner({ message, address, retrying, onRetry, cause = "funds" }: {
  message: string | null;
  address: string | null;
  retrying: boolean;
  onRetry: () => Promise<void>;
  /** "funds" (default) or "wallet" — the headline has to name the real cause. */
  cause?: "funds" | "wallet";
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
  };
  return <div className="network-banner funding-banner">
    <div className="funding-copy">
      <div><strong>{cause === "wallet" ? "Your wallet changed account." : "Devnet wallet needs test funds."}</strong> {message}</div>
      {cause === "wallet"
        ? <small>Trading is paused until you reconnect or switch back to the temporary burner wallet. We will not sign with a wallet you did not choose.</small>
        : <small>If the PREDICT faucet is down, disabled or rate-limited, you can still browse and quote. A trade needs a little devnet SOL for the network fee (about 0.002 SOL) as well as test mUSDC: copy the address, get SOL from the Solana faucet, then Retry. PREDICT's DEVNET.md documents the $FAUCET_mUSDC button on their devnet front end.</small>}
    </div>
    <div className="funding-actions">
      {cause === "funds" && <>
        <button onClick={copy} disabled={!address}>{copied ? "Address copied" : "Copy wallet address"}</button>
        <a href="https://faucet.solana.com/" target="_blank" rel="noreferrer">Get devnet SOL</a>
        <a href="https://github.com/sparkfun-labs/pm-amm/blob/main/DEVNET.md" target="_blank" rel="noreferrer" title="PREDICT's documented devnet path: the $FAUCET_mUSDC button on their devnet front end, and devnet SOL from the Solana faucet">How to get test mUSDC</a>
      </>}
      {cause === "wallet"
        ? <button onClick={() => void onRetry()} disabled={retrying}>{retrying ? "Checking…" : "Reconnect my wallet"}</button>
        : <button onClick={() => void onRetry()} disabled={retrying || !address}>{retrying ? "Checking…" : "Retry funding"}</button>}
    </div>
  </div>;
}

export function Footer() {
  return <footer className="site-footer">
    <Logo />
    <p>Software deadlines, settled with public evidence.</p>
    <div><span>Solana devnet</span><span>Built on PREDICT pm-AMM</span><span>No real funds</span><a href={`${import.meta.env.BASE_URL}markets.json`} target="_blank" rel="noreferrer">Public JSON API</a></div>
  </footer>;
}

export function Toast({ children, tone = "success" }: { children: ReactNode; tone?: "success" | "error" }) {
  return <div className={`toast toast-${tone}`} role="status">{children}</div>;
}
