// Bounded live proof: one liquidity deposit on our own devnet market, with a read-back diff.
// Cleanup is intentionally not attempted: withdrawLiquidity burns the entire LP position
// (including the 50 mUSDC that seeded the market), and an additive deposit is harmless.
const fs = require("fs");
const path = require("path");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const { i80f48ToNumber } = require("@pm-amm/sdk/math");

const ROOT = path.resolve(__dirname, "..");
const DEPOSIT_USDC = 10;

(async () => {
  const external = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/external-demo.json"), "utf8"));
  const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"))));
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.fromProvider(
    new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" }),
    new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
    new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"),
  );
  const marketPda = new PublicKey(external.marketPda);

  const snapshot = async () => {
    const market = await client.fetchMarket(marketPda);
    const lp = await client.fetchLpPosition(marketPda, wallet.publicKey).catch(() => null);
    return {
      totalLpSharesRaw: i80f48ToNumber(market.totalLpShares),
      lZero: i80f48ToNumber(market.lZero),
      lpSharesRaw: lp ? i80f48ToNumber(lp.shares) : 0,
      lpCollateralRaw: lp ? Number(lp.collateralDeposited.toString()) : 0,
      lpSharesRawBits: lp ? lp.shares.toString() : "0",
    };
  };

  const baseline = await snapshot();
  console.log("baseline", JSON.stringify(baseline));

  const signature = await client.send.depositLiquidity(marketPda, DEPOSIT_USDC);
  await connection.confirmTransaction(signature, "confirmed");
  console.log("deposit", signature);

  const readBack = await snapshot();
  console.log("read-back", JSON.stringify(readBack));

  const diff = {
    lpSharesDeltaRaw: readBack.lpSharesRaw - baseline.lpSharesRaw,
    lpSharesDeltaHuman: (readBack.lpSharesRaw - baseline.lpSharesRaw) / 1e6,
    collateralDeltaRaw: readBack.lpCollateralRaw - baseline.lpCollateralRaw,
    collateralDeltaHuman: (readBack.lpCollateralRaw - baseline.lpCollateralRaw) / 1e6,
    totalSharesDeltaRaw: readBack.totalLpSharesRaw - baseline.totalLpSharesRaw,
    totalSharesDeltaHuman: (readBack.totalLpSharesRaw - baseline.totalLpSharesRaw) / 1e6,
  };

  const proof = {
    hypothesis: "A user can add pm-AMM liquidity to a live Deadline market and the LP position is credited on-chain",
    proof_label: diff.lpSharesDeltaRaw > 0 && diff.collateralDeltaRaw === DEPOSIT_USDC * 1e6 ? "PROVEN" : "OBSERVED",
    proof_basis: "executed-live",
    actor: "project devnet wallet (our own market, devnet only)",
    owner: "project devnet wallet",
    object_id: external.marketPda,
    canary: `HERMES-CANARY-${external.marketId}`,
    actor_mutations: { create: 0, update: 1, delete: 0 },
    baseline,
    mutation: { instruction: "depositLiquidity", amountUsdc: DEPOSIT_USDC, signature, explorer: `https://solscan.io/tx/${signature}?cluster=devnet` },
    read_back: { snapshot: readBack, diff },
    measured_impact: `LP shares +${diff.lpSharesDeltaHuman} and collateral +${diff.collateralDeltaHuman} mUSDC on market #${external.marketId}; total LP shares +${diff.totalSharesDeltaHuman}`,
    counterevidence: "none: the read-back shows the credited position and increased total LP shares",
    cleanup: "not attempted: withdrawLiquidity burns the entire LP position (seeded 50 mUSDC included); an additive devnet deposit is harmless and keeps the market more liquid",
    evidence_refs: ["artifacts/lp-proof.json", `https://solscan.io/tx/${signature}?cluster=devnet`],
  };

  fs.writeFileSync(path.join(ROOT, "artifacts/lp-proof.json"), JSON.stringify(proof, null, 2));
  console.log(JSON.stringify(proof, null, 2));
  if (proof.proof_label !== "PROVEN") throw new Error("LP deposit did not produce the expected on-chain credit");
})().catch((error) => {
  console.error(`LP PROOF FAILED: ${error.message}`);
  process.exit(1);
});
