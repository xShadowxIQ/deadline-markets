
/**
 * Compares, for all four USDC-leg directions:
 *   - the new upstream SDK helper (estimateSwapOutputNet)
 *   - our app's verified quoteSwap (src/lib/pm-amm-helpers.ts, written from the
 *     same oracle and checked against a real receipt)
 *   - the PROGRAM itself (devnet simulation)
 */
const fs = require("fs");
const path = require("path");
const { Connection, PublicKey, Transaction, ComputeBudgetProgram, Keypair } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { estimateSwapOutputNet } = require("/root/.hermes/cache/scratch/pm-amm-upstream/packages/sdk/src/math.ts");

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MARKET = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
const CREATOR = new PublicKey("8EJdrvnfQiCpEELtAcLEX19Gdvkj2Db47egQH3SChYtn");

// --- our app's algorithm, transcribed from src/lib/pm-amm-helpers.ts ---
const { phi, capitalPhi } = require("/root/.hermes/cache/scratch/pm-amm-upstream/packages/sdk/src/math.ts");
const Z_CLAMP = 40;
const base = (u) => u * capitalPhi(u) + phi(u);
const solveU = (f, target, increasing) => {
  let lo = -40, hi = 40;
  for (let i = 0; i < 200; i += 1) {
    const mid = (lo + hi) / 2;
    const v = f(mid);
    if (increasing ? v < target : v > target) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
};
const xFromY = (y, L) => y - L * solveU(base, y / L, true);
const yFromX = (x, L) => { const u = solveU((v) => base(v) - v, x / L, false); return x + u * L; };
const clampZ = (z) => Math.max(-Z_CLAMP, Math.min(Z_CLAMP, z));
function appCurveOut(x, y, L, dir, dIn) {
  switch (dir) {
    case "usdcToYes": return dIn + (x - xFromY(y + dIn, L));
    case "usdcToNo": return dIn + (y - yFromX(x + dIn, L));
    case "yesToUsdc": return y - L * base(clampZ((y - x - dIn) / L));
    case "noToUsdc": { const z = clampZ((y - x + dIn) / L); return x - L * (base(z) - z); }
  }
}
function appQuote(x, y, L, dir, amountIn) {
  const FEE_BPS = 200;
  const usdcIn = dir === "usdcToYes" || dir === "usdcToNo";
  const usdcOut = dir === "yesToUsdc" || dir === "noToUsdc";
  const feeIn = usdcIn ? Math.floor((amountIn * FEE_BPS) / 10000) : 0;
  const gross = Math.max(Math.floor(appCurveOut(x, y, L, dir, amountIn - feeIn)), 0);
  const feeOut = usdcOut ? Math.floor((gross * FEE_BPS) / 10000) : 0;
  return { out: gross - feeOut, fee: feeIn + feeOut };
}

(async () => {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.readOnly(connection, PROGRAM, USDC);
  const market = await client.fetchMarket(MARKET);
  const I80 = BigInt(2) ** BigInt(48);
  const dec = (v) => { const bn = BigInt(v.toString()); return Number(bn / I80) + Number(bn % I80) / Number(I80); };
  const endTs = market.endTs.toNumber();
  const lastAccrualTs = market.lastAccrualTs.toNumber();
  const nowSecs = Math.floor(Date.now() / 1000);
  const lZero = dec(market.lZero);
  const L = lZero * Math.sqrt(Math.max(endTs - nowSecs, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - lastAccrualTs, 1));
  const scale = lLast > 0 ? L / lLast : 0;
  const x = dec(market.reserveYes) * scale;
  const y = dec(market.reserveNo) * scale;

  const secret = JSON.parse(fs.readFileSync(path.resolve(__dirname, ".devnet-wallet.json"), "utf8"));
  const keypair = Keypair.fromSecretKey(Uint8Array.from(secret));

  const yesMint = client.yesMint(MARKET);
  const noMint = client.noMint(MARKET);
  const USDC_STR = USDC.toBase58(), YES_STR = yesMint.toBase58(), NO_STR = noMint.toBase58();

  async function sim(direction, amountIn) {
    const ix = await client.ix.swap({
      signer: CREATOR, market: MARKET, direction, amountIn, minOutput: 0,
      creatorAuthority: CREATOR, collateralMint: USDC,
    });
    const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 })).add(ix);
    tx.feePayer = CREATOR;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    tx.partialSign(keypair);
    const sim = await connection.simulateTransaction(tx, undefined, false);
    if (sim.value.err) return { error: JSON.stringify(sim.value.err) };
    const map = (m) => new Map((m || []).map((e) => [`${e.accountIndex}:${e.mint}`, BigInt(e.uiTokenAmount.amount)]));
    const pre = map(sim.value.preTokenBalances), post = map(sim.value.postTokenBalances);
    const deltas = [];
    for (const [k, after] of post) {
      const before = pre.get(k) ?? 0n;
      const d = after - before;
      if (d !== 0n) deltas.push({ accountIndex: Number(k.split(":")[0]), mint: k.split(":")[1], delta: Number(d) });
    }
    for (const [k, before] of pre) {
      if (!post.has(k)) deltas.push({ accountIndex: Number(k.split(":")[0]), mint: k.split(":")[1], delta: -Number(before) });
    }
    return { deltas };
  }

  // The user's receipt, read from the program's own transfers.
  // For a buy: the outcome tokens the user received (the user's outcome ATA).
  // For a sell: the USDC the user received = vault gross outflow - the fee.
  function programReceipt(direction, deltas) {
    if (direction === "usdcToYes" || direction === "usdcToNo") {
      const mint = direction === "usdcToYes" ? YES_STR : NO_STR;
      const buys = deltas.filter((d) => d.mint === mint && d.delta > 0);
      return buys.reduce((s, d) => s + d.delta, 0);
    }
    const vaultOut = deltas.find((d) => d.mint === USDC_STR && d.delta < 0);
    if (!vaultOut) return null;
    const gross = Math.abs(vaultOut.delta);
    const totalFee = Math.floor((gross * 200) / 10000);
    return gross - totalFee;
  }

  const cases = [
    ["usdcToYes", 1_000_000], ["usdcToNo", 1_000_000],
    ["yesToUsdc", 100_000], ["noToUsdc", 100_000],
  ];
  const rows = [];
  for (const [direction, amountIn] of cases) {
    const helper = estimateSwapOutputNet(x, y, L, amountIn, direction);
    const app = appQuote(x, y, L, direction, amountIn);
    const out = await sim(direction, amountIn);
    const program = out.deltas ? programReceipt(direction, out.deltas) : null;
    rows.push({
      direction, amountIn,
      helperNet: Math.round(helper.output), helperFee: helper.fee,
      appNet: app.out, appFee: app.fee,
      programNet: program,
      helperVsProgram: program === null ? null : Math.round(helper.output) - program,
      appVsProgram: program === null ? null : app.out - program,
    });
    const r = rows[rows.length - 1];
    console.log(`${direction.padEnd(11)} helper ${String(r.helperNet).padStart(8)} | app ${String(r.appNet).padStart(8)} | program ${String(program).padStart(8)} | helper-vs-prog ${r.helperVsProgram} | app-vs-prog ${r.appVsProgram}`);
  }
  fs.writeFileSync("/root/.hermes/cache/scratch/fee-verify-all.json", JSON.stringify(rows, null, 2));
})().catch((e) => { console.error("ERR", e.message); console.error((e.stack || "").split("\n").slice(0, 4).join("\n")); process.exit(1); });
