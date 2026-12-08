
/**
 * Does the SDK's documented "mirror the buy math with reversed sides" trick
 * match the program for a SELL? The reference app uses that trick as its
 * client-side fallback. The oracle uses a different mechanism (the price
 * identity). This simulates the real instruction and compares all three.
 */
const fs = require("fs");
const path = require("path");
const { Connection, PublicKey, Transaction, ComputeBudgetProgram, Keypair } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { estimateSwapOutput } = require("/root/.hermes/cache/scratch/pm-amm-upstream/packages/sdk/src/math.ts");

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MARKET = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
const CREATOR = new PublicKey("8EJdrvnfQiCpEELtAcLEX19Gdvkj2Db47egQH3SChYtn");

// --- the oracle-exact sell path (same maths as our app's curveOut) ---
const { phi, capitalPhi } = require("/root/.hermes/cache/scratch/pm-amm-upstream/packages/sdk/src/math.ts");
const base = (u) => u * capitalPhi(u) + phi(u);
const clampZ = (z) => Math.max(-40, Math.min(40, z));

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
  const creatorYes = getAssociatedTokenAddressSync(yesMint, CREATOR, true);
  const held = await connection.getTokenAccountBalance(creatorYes);
  console.log("creator holds YES:", held.value.amount);

  const amountIn = 100_000; // 0.1 YES
  // (a) the SDK's documented mirror trick (what the reference app uses)
  const mirroredGross = estimateSwapOutput(x, y, L, amountIn, "no");
  const mirroredNet = Math.floor((mirroredGross.output * 9800) / 10000);
  // (b) the oracle-exact price-identity path
  const oracleGross = y - L * base(clampZ((y - x - amountIn) / L));
  const oracleNet = Math.floor(oracleGross * 9800 / 10000);

  console.log("mirrored gross", mirroredGross.output.toFixed(0), "net", mirroredNet);
  console.log("oracle   gross", oracleGross.toFixed(0), "net", oracleNet);

  const ix = await client.ix.swap({
    signer: CREATOR, market: MARKET, direction: "yesToUsdc", amountIn, minOutput: 0,
    creatorAuthority: CREATOR, collateralMint: USDC,
  });
  const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 })).add(ix);
  tx.feePayer = CREATOR;
  tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  tx.partialSign(keypair);
  const sim = await connection.simulateTransaction(tx, undefined, false);
  if (sim.value.err) { console.log("sim err", JSON.stringify(sim.value.err)); process.exit(0); }
  const map = (m) => new Map((m || []).map((e) => [`${e.accountIndex}:${e.mint}`, BigInt(e.uiTokenAmount.amount)]));
  const pre = map(sim.value.preTokenBalances), post = map(sim.value.postTokenBalances);
  for (const [k, after] of post) {
    const before = pre.get(k) ?? 0n;
    const d = after - before;
    if (d !== 0n) console.log("delta acct", k.split(":")[0], k.split(":")[1], Number(d));
  }
})().catch((e) => { console.error("ERR", e.message); console.error((e.stack || "").split("\n").slice(0, 4).join("\n")); process.exit(1); });
