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

export function Header({ onCreate, wallet, balance, status }: {
  onCreate: () => void;
  wallet: string | null;
  balance: number | null;
  status: string;
}) {
  return <header className="site-header">
    <Logo />
    <div className="header-actions">
      <a className="icon-link" href="https://github.com/xShadowxIQ/deadline-markets" target="_blank" rel="noreferrer" aria-label="Source code">
        <Github size={19} />
      </a>
      <div className={`wallet-pill ${status === "ready" ? "is-ready" : ""}`} title="Temporary browser wallet on Solana devnet">
        <Wallet size={15} />
        <span>{wallet ? shortKey(wallet) : "Preparing wallet"}</span>
        {balance !== null && <strong>{balance.toFixed(1)} mUSDC</strong>}
      </div>
      <button className="button button-primary create-top" onClick={onCreate}><Plus size={17} /> New market</button>
    </div>
  </header>;
}

export function FundingBanner({ message, address, retrying, onRetry }: {
  message: string | null;
  address: string | null;
  retrying: boolean;
  onRetry: () => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
  };
  return <div className="network-banner funding-banner">
    <div className="funding-copy">
      <div><strong>Devnet wallet needs test funds.</strong> {message}</div>
      <small>You can still browse markets. If the PREDICT faucet is down or rate-limited, copy this wallet address, get SOL and test mUSDC from the two faucets, then retry.</small>
    </div>
    <div className="funding-actions">
      <button onClick={copy} disabled={!address}>{copied ? "Address copied" : "Copy wallet address"}</button>
      <a href="https://faucet.solana.com/" target="_blank" rel="noreferrer">Get devnet SOL</a>
      <a href="https://pm-amm-devnet.vercel.app/" target="_blank" rel="noreferrer">Get test mUSDC</a>
      <button onClick={() => void onRetry()} disabled={retrying || !address}>{retrying ? "Checking…" : "Retry funding"}</button>
    </div>
  </div>;
}

export function Footer() {
  return <footer className="site-footer">
    <Logo />
    <p>Software deadlines, settled with public evidence.</p>
    <div><span>Solana devnet</span><span>Built on PREDICT pm-AMM</span><span>No real funds</span></div>
  </footer>;
}

export function Toast({ children, tone = "success" }: { children: ReactNode; tone?: "success" | "error" }) {
  return <div className={`toast toast-${tone}`} role="status">{children}</div>;
}
