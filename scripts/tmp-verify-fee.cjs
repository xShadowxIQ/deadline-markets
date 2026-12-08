
/**
 * Verifies the new upstream fee-aware quote helper against the PROGRAM.
 *
 * For each swap direction it simulates the real instruction on devnet and
 * reads the token-balance deltas the program caused, then compares them with
 * what the helper predicts. The chain is the referee.
 */
const fs = require("fs");
const path = require("path");
const { Connection, PublicKey, Transaction, ComputeBudgetProgram, Keypair } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const {
  estimateSwapOutput,
  estimateSwapOutputNet,
} = require("/root/.hermes/cache/scratch/pm-amm-upstream/packages/sdk/src/math.ts");

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MARKET = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
const CREATOR = new PublicKey("8EJdrvnfQiCpEELtAcLEX19Gdvkj2Db47egQH3SChYtn");

function balances(map) {
  const out = new Map();
  for (const entry of map || []) {
    const key = `${entry.accountIndex}:${entry.mint}`;
    out.set(key, { accountIndex: entry.accountIndex, mint: entry.mint, amount: BigInt(entry.uiTokenAmount.amount) });
  }
  return out;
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
  const lEff = lZero * Math.sqrt(Math.max(endTs - nowSecs, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - lastAccrualTs, 1));
  const scale = lLast > 0 ? lEff / lLast : 0;
  const x = dec(market.reserveYes) * scale;
  const y = dec(market.reserveNo) * scale;

  const secret = JSON.parse(fs.readFileSync(path.resolve(__dirname, ".devnet-wallet.json"), "utf8"));
  const keypair = Keypair.fromSecretKey(Uint8Array.from(secret));

  const yesMint = client.yesMint(MARKET);
  const noMint = client.noMint(MARKET);

  async function sim(direction, amountIn) {
    const ix = await client.ix.swap({
      signer: CREATOR, market: MARKET, direction, amountIn, minOutput: 0,
      creatorAuthority: CREATOR, collateralMint: USDC,
    });
    const tx = new Transaction()
      .add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }))
      .add(ix);
    tx.feePayer = CREATOR;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    tx.partialSign(keypair);
    const sim = await connection.simulateTransaction(tx, undefined, false);
    if (sim.value.err) return { error: JSON.stringify(sim.value.err) };
    const pre = balances(sim.value.preTokenBalances);
    const post = balances(sim.value.postTokenBalances);
    const deltas = [];
    for (const [key, after] of post) {
      const before = pre.get(key);
      const delta = after.amount - (before ? before.amount : 0n);
      if (delta !== 0n) deltas.push({ accountIndex: after.accountIndex, mint: after.mint, delta: Number(delta) });
    }
    for (const [key, before] of pre) {
      if (!post.has(key)) deltas.push({ accountIndex: before.accountIndex, mint: before.mint, delta: -Number(before.amount) });
    }
    return { deltas };
  }

  const results = [];
  for (const [direction, amountIn] of [["usdcToYes", 1_000_000], ["usdcToNo", 1_000_000]]) {
    const helper = estimateSwapOutputNet(x, y, lEff, amountIn, direction);
    const gross = estimateSwapOutput(x, y, lEff, amountIn, direction === "usdcToYes" ? "yes" : "no");
    const out = await sim(direction, amountIn);
    console.log(`\n=== ${direction} ${amountIn / 1e6} mUSDC ===`);
    console.log(`helper gross ${gross.output.toFixed(0)} | net ${helper.output.toFixed(0)} | fee ${helper.fee}`);
    console.log("program:", JSON.stringify(out));
    results.push({ direction, amountIn, helperNet: helper.output, helperFee: helper.fee, program: out });
  }
  fs.writeFileSync("/root/.hermes/cache/scratch/fee-verify.json", JSON.stringify(results, null, 2));
})().catch((e) => { console.error("ERR", e.message); console.error((e.stack || "").split("\n").slice(0, 4).join("\n")); process.exit(1); });
