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
import { useCallback, useEffect, useMemo, useState } from "react";
import { Connection, Keypair } from "@solana/web3.js";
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

export type BurnerStatus = "loading" | "funding" | "ready" | "unfunded" | "error";

/** A wallet is usable when it can pay fees and buy at least a small amount. */
export function isFunded(balances: Balances | null): boolean {
  return Boolean(balances && balances.sol >= LOW.sol && balances.usdc >= LOW.usdc);
}

export function useBurnerWallet(opts: { storageKey?: string; rpc?: string } = {}) {
  const { storageKey, rpc = DEVNET.rpc } = opts;
  const connection = useMemo(() => new Connection(rpc, "confirmed"), [rpc]);
  const [keypair, setKeypair] = useState<Keypair | null>(null);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [status, setStatus] = useState<BurnerStatus>("loading");
  const [error, setError] = useState<string | null>(null);

  // localStorage only exists in the browser: create/load after mount (SSR-safe).
  useEffect(() => setKeypair(loadOrCreateBurner(storageKey)), [storageKey]);

  const client: PmAmmClient | null = useMemo(
    () => (keypair ? createBurnerClient(connection, keypair) : null),
    [connection, keypair],
  );

  // On load we only *read* the balances. Asking the faucet for a top-up is a
  // burst of RPC traffic that every visitor would pay for, which throttles
  // the shared public endpoint and slows the board down for everyone. The
  // top-up happens when the visitor actually wants to trade.
  useEffect(() => {
    if (!keypair) return;
    let cancelled = false;
    setStatus("loading");
    getBalances(connection, keypair.publicKey).then((balances) => {
      if (cancelled) return;
      setBalances(balances);
      setError(null);
      setStatus(isFunded(balances) ? "ready" : "unfunded");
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
  }, [connection, keypair]);

  /** Re-read balances (call after a trade). Never throws: a rate-limited RPC
   *  should not break the page, it just leaves the last known balance. */
  const refresh = useCallback(async () => {
    if (!keypair) return;
    try {
      setBalances(await getBalances(connection, keypair.publicKey));
    } catch {
      // keep the previous balances
    }
  }, [connection, keypair]);

  /**
   * Fund the wallet only when the visitor wants to trade. Returns whether the
   * wallet is usable afterwards.
   */
  const fundIfNeeded = useCallback(async (): Promise<boolean> => {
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
    if (isFunded(current)) {
      if (fresh) setBalances(fresh);
      setError(null);
      setStatus("ready");
      return true;
    }
    setStatus("funding");
    try {
      const result = await ensureFunded(connection, keypair.publicKey);
      setBalances(result.balances);
      if (result.fund && !result.fund.funded && !isFunded(result.balances)) {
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
  }, [balances, connection, keypair]);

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
    publicKey: keypair?.publicKey ?? null,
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
