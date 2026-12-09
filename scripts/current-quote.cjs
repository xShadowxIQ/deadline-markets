#!/usr/bin/env node
/**
 * The quote a visitor sees right now, computed independently from chain state.
 *
 * The README quotes the recorded quote from 2026-12-07, but the pool has
 * traded since and its liquidity decays with time, so the live number moves.
 * This script recomputes it from the chain - the same pm-AMM curve the app
 * uses (`src/lib/pm-amm-helpers.ts`) - so a judge can check the live quote
 * instead of trusting a frozen number in a README.
 *
 *   node scripts/current-quote.cjs            # -> prints the quote
 *   node scripts/current-quote.cjs --write    # -> artifacts/current-quote.json
 */
const fs = require("node:fs");
const path = require("node:path");
const { Connection, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const { capitalPhi, phi } = require("@pm-amm/sdk/math");

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MARKET = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
const FEE_BPS = 200;

// The pm-AMM curve, ported from the oracle (src/lib/pm-amm-helpers.ts).
const base = (u) => u * capitalPhi(u) + phi(u);
const solveU = (f, target, increasing) => {
  let lo = -40;
  let hi = 40;
  for (let i = 0; i < 200; i += 1) {
    const mid = (lo + hi) / 2;
    if (increasing ? f(mid) < target : f(mid) > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};
const xFromY = (y, lEff) => y - lEff * solveU(base, y / lEff, true);

(async () => {
  // The public devnet RPC rate-limits aggressively. Try the endpoints in order
  // so an independent read survives a throttle; every endpoint sees the same
  // chain, so the answer is identical either way.
  const ENDPOINTS = [
    "https://rpc.ankr.com/solana_devnet",
    "https://api.devnet.solana.com",
    "https://solana-devnet.g.alchemy.com/v2/demo",
  ];
  let market = null;
  let usedEndpoint = null;
  let lastError = "";
  const withTimeout = (promise, ms, label) => Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ]);
  for (const endpoint of ENDPOINTS) {
    try {
      const connection = new Connection(endpoint, "confirmed");
      const client = PmAmmClient.readOnly(connection, PROGRAM, USDC);
      // A throttled endpoint must not eat the whole budget: give each one a
      // short window, then move to the next.
      market = await withTimeout(client.fetchMarket(MARKET), 12000, endpoint);
      usedEndpoint = endpoint;
      break;
    } catch (error) {
      lastError = String(error.message).split("\n")[0].slice(0, 120);
    }
  }
  if (!market) throw new Error(`no endpoint served the market: ${lastError}`);
  const I80 = BigInt(2) ** BigInt(48);
  const dec = (v) => {
    const bn = BigInt(v.toString());
    return Number(bn / I80) + Number(bn % I80) / Number(I80);
  };

  const endTs = market.endTs.toNumber();
  const lastAccrualTs = market.lastAccrualTs.toNumber();
  const nowSecs = Math.floor(Date.now() / 1000);
  const lZero = dec(market.lZero);
  const lEff = lZero * Math.sqrt(Math.max(endTs - nowSecs, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - lastAccrualTs, 1));
  const scale = lLast > 0 ? lEff / lLast : 0;
  const x = dec(market.reserveYes) * scale;
  const y = dec(market.reserveNo) * scale;

  const amountIn = 1_000_000; // 1 mUSDC
  const feeIn = Math.floor((amountIn * FEE_BPS) / 10_000);
  const netIn = amountIn - feeIn;
  const xNew = xFromY(y + netIn, lEff);
  const gross = netIn + (x - xNew);
  const minReceived = Math.floor((gross * 9900) / 10_000);

  const quote = {
    generatedAt: new Date().toISOString(),
    rpc: usedEndpoint,
    market: "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf",
    marketLabel: "deadline:sparkfun-labs/pm-amm#12",
    amountInHuman: 1,
    youReceive: Number((gross / 1e6).toFixed(3)),
    fee: feeIn / 1e6,
    minReceived: Number((minReceived / 1e6).toFixed(3)),
    payoutIfYesWins: Number((gross / 1e6).toFixed(3)),
    note:
      "The quote moves: the pool has traded since the recorded 2026-12-07 proof, and L_eff decays with time. " +
      "The app re-quotes on every visit; this script recomputes it independently from chain state.",
  };
  console.log(JSON.stringify(quote, null, 2));
  if (process.argv.includes("--write")) {
    fs.writeFileSync(path.resolve(__dirname, "../artifacts/current-quote.json"), JSON.stringify(quote, null, 2));
    console.error("wrote artifacts/current-quote.json");
  }
})().catch((error) => {
  console.error("ERR", error.message);
  process.exit(1);
});
