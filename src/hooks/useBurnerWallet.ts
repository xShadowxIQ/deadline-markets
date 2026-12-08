"use client";
/**
 * React hook: a funded devnet burner wallet + a signing pm-AMM client.
 *
 *   const { client, publicKey, balances, status, error, refresh } = useBurnerWallet();
 *   await client?.send.swap(market, "usdcToYes", 5_000_000, minOut);
 *   refresh();
 *
 * See burner.ts for the DEVNET-ONLY caveat.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { friendlyError } from "../lib/view";
import type { PmAmmClient } from "@pm-amm/sdk";
import {
  DEVNET,
  LOW,
  type Balances,
  createBurnerClient,
  ensureFunded,
  exportBurner,
  getBalances,
  importBurner,
  loadOrCreateBurner,
  resetBurner,
} from "../lib/burner";
import {
  connectInjectedWallet,
  createInjectedClient,
  detectInjectedProvider,
} from "../lib/injected-wallet";

export type BurnerStatus = "loading" | "funding" | "ready" | "unfunded" | "error" | "wallet-changed";

/** A wallet is usable when it can pay fees and buy at least a small amount. */
export function isFunded(balances: Balances | null, needUsdc = LOW.usdc): boolean {
  return Boolean(balances && balances.sol >= LOW.sol && balances.usdc >= needUsdc);
}

export function useBurnerWallet(opts: { storageKey?: string; rpc?: string } = {}) {
  const { storageKey, rpc = DEVNET.rpc } = opts;
  const connection = useMemo(() => new Connection(rpc, "confirmed"), [rpc]);
  const [keypair, setKeypair] = useState<Keypair | null>(null);
  /** A wallet the visitor connected themselves (Phantom, Solflare, Backpack). */
  const [external, setExternal] = useState<{ address: string; client: PmAmmClient } | null>(null);
  /** True while the visitor's wallet is in a changed state (trading blocked). */
  const walletChangedRef = useRef(false);
  const [externalAvailable, setExternalAvailable] = useState(false);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [status, setStatus] = useState<BurnerStatus>("loading");
  const [error, setError] = useState<string | null>(null);

  // localStorage only exists in the browser: create/load after mount (SSR-safe).
  useEffect(() => setKeypair(loadOrCreateBurner(storageKey)), [storageKey]);

  // A visitor may bring their own wallet instead of the burner.
  useEffect(() => {
    setExternalAvailable(Boolean(detectInjectedProvider()));
  }, []);

  /** Connects a wallet the visitor already has and switches to it. */
  const connectExternalWallet = useCallback(async (): Promise<string | null> => {
    const provider = detectInjectedProvider();
    if (!provider) return null;
    try {
      const address = await connectInjectedWallet(provider);
      walletChangedRef.current = false;
      // Drop the burner's balances immediately: showing them under the
      // visitor's own address would be wrong.
      setBalances(null);
      setExternal({ address, client: createInjectedClient(provider, address, connection) });
      // If the visitor switches accounts in their wallet, drop the stale
      // connection. We must NOT fall back to the burner here: the visitor
      // believes they are trading with their own wallet, and silently signing
      // with a different key would be the worst thing this app could do.
      const onAccountChanged = () => {
        walletChangedRef.current = true;
        setExternal(null);
        setBalances(null);
        setStatus("wallet-changed");
        setError("Connect again to trade — we will not switch you to a different wallet without asking.");
      };
      provider.on?.("accountChanged", onAccountChanged);
      provider.on?.("disconnect", onAccountChanged);
      setError(null);
      setStatus("ready");
      const balances = await getBalances(connection, new PublicKey(address)).catch(() => null);
      if (balances) setBalances(balances);
      return address;
    } catch (caught) {
      setError(friendlyError(caught));
      setStatus("error");
      return null;
    }
  }, [connection]);

  /** Goes back to the burner wallet. */
  const disconnectExternalWallet = useCallback(() => {
    walletChangedRef.current = false;
    setExternal(null);
    setBalances(null);
    setError(null);
    setStatus("loading");
    if (keypair) {
      getBalances(connection, keypair.publicKey)
        .then((balances) => {
          setBalances(balances);
          setStatus(isFunded(balances) ? "ready" : "unfunded");
        })
        .catch(() => setStatus("unfunded"));
    }
  }, [connection, keypair]);

  const walletChanged = status === "wallet-changed";
  const client: PmAmmClient | null = useMemo(
    // Once the visitor has connected their own wallet, we never fall back to
    // the burner without an explicit action. A failed reconnect (they
    // dismissed the wallet prompt) used to set the status to "error", which
    // cleared the wallet-changed flag and handed the signing key back to the
    // burner - the one thing this app must never do.
    () => {
      if (walletChangedRef.current || walletChanged) return null;
      return external?.client ?? (keypair ? createBurnerClient(connection, keypair) : null);
    },
    [connection, external, keypair, walletChanged, status],
  );

  // On load we only *read* the balances. Asking the faucet for a top-up is a
  // burst of RPC traffic that every visitor would pay for, which throttles
  // the shared public endpoint and slows the board down for everyone. The
  // top-up happens when the visitor actually wants to trade.
  useEffect(() => {
    if (!keypair || external) return;
    let cancelled = false;
    // Do not overwrite the wallet-changed state (the visitor must reconnect).
    if (!walletChangedRef.current) setStatus("loading");
    getBalances(connection, keypair.publicKey).then((balances) => {
      if (cancelled) return;
      setBalances(balances);
      // Never overwrite the "your wallet changed account" state: the visitor
      // must reconnect, not be silently moved to the burner.
      if (walletChangedRef.current) return;
      setStatus(isFunded(balances) ? "ready" : "unfunded");
      setError(null);
    }).catch((caught) => {
      // The public devnet RPC rate-limits bursts. Never let that become an
      // unhandled rejection: show it and keep the page usable.
      if (cancelled) return;
      setError(friendlyError(caught));
      setStatus("error");
    });
    return () => {
      cancelled = true;
    };
  }, [connection, external, keypair]);

  // A stable PublicKey: minting a new one every render re-fires the
  // position and balance effects on every tick.
  const externalPublicKey = useMemo(
    () => (external ? new PublicKey(external.address) : null),
    [external],
  );

  /** Re-read balances (call after a trade). Never throws: a rate-limited RPC
   *  should not break the page, it just leaves the last known balance. */
  const refresh = useCallback(async () => {
    const owner = externalPublicKey ?? keypair?.publicKey;
    if (!owner) return;
    try {
      setBalances(await getBalances(connection, owner));
    } catch {
      // keep the previous balances
    }
  }, [connection, externalPublicKey, keypair]);

  /**
   * Fund the wallet only when the visitor wants to trade. Returns whether the
   * wallet is usable afterwards.
   */
  const fundIfNeeded = useCallback(async (needUsdc = LOW.usdc): Promise<boolean> => {
    // A visitor's own wallet is never topped up from the shared faucet: it
    // holds their own SOL and mUSDC, and the faucet claim would be for a key
    // that never signs.
    if (external) {
      setError(null);
      setStatus("ready");
      return true;
    }
    if (!keypair) return false;
    // A throttled balance read must not look like an empty wallet. If we last
    // saw this wallet funded, trust that. If we could not read it at all, let
    // the transaction itself decide: the chain's own error is the honest one,
    // and blocking the click on a failed balance read is not.
    const fresh = await getBalances(connection, keypair.publicKey).catch(() => null);
    const current = fresh ?? balances;
    if (current === null || current === undefined) {
      setStatus("ready");
      return true;
    }
    if (isFunded(current, needUsdc)) {
      if (fresh) setBalances(fresh);
      setError(null);
      setStatus("ready");
      return true;
    }
    setStatus("funding");
    try {
      const result = await ensureFunded(connection, keypair.publicKey);
      setBalances(result.balances);
      if (result.fund && !result.fund.funded && !isFunded(result.balances, needUsdc)) {
        setError(result.fund.reason);
        setStatus("error");
        return false;
      }
      setError(null);
      setStatus("ready");
      return true;
    } catch (caught) {
      setError(friendlyError(caught));
      setStatus("error");
      return false;
    }
  }, [balances, connection, external, keypair]);

  const retryFunding = useCallback(async () => {
    if (!keypair) return;
    setStatus("funding");
    try {
      const result = await ensureFunded(connection, keypair.publicKey);
      setBalances(result.balances);
      const empty = !isFunded(result.balances);
      if (result.fund && !result.fund.funded && empty) {
        setError(result.fund.reason);
        setStatus("error");
      } else {
        setError(null);
        setStatus("ready");
      }
    } catch (caught) {
      // Never show raw RPC internals (a 429 carries a JSON-RPC body).
      setError(friendlyError(caught));
      setStatus("error");
    }
  }, [connection, keypair]);

  return {
    // True while the visitor's own wallet is in the changed state - even if a
    // failed reconnect moved the status to "error". The banner must not blame
    // the faucet for a rejected wallet prompt.
    walletChanged: walletChangedRef.current || status === "wallet-changed",
    // While the visitor's own wallet is in the changed state we show no
    // wallet at all: falling back to the burner address would read as
    // "we switched you back" while trading is still blocked.
    publicKey: walletChangedRef.current || status === "wallet-changed"
      ? null
      : externalPublicKey ?? keypair?.publicKey ?? null,
    externalAddress: external?.address ?? null,
    externalAvailable,
    connectExternalWallet,
    disconnectExternalWallet,
    fundIfNeeded,
    retryFunding,
    client,
    connection,
    balances,
    status,
    error,
    refresh,
    /** Base58 secret, e.g. for a "copy my wallet" button. */
    exportKey: () => exportBurner(storageKey),
    /** Switch to an exported wallet (e.g. the same user on another device). */
    importKey: (secret: string) => setKeypair(importBurner(secret, storageKey)),
    /** Drop this wallet and start over with a new, freshly funded one. */
    reset: () => {
      resetBurner(storageKey);
      setKeypair(loadOrCreateBurner(storageKey));
    },
  };
}
