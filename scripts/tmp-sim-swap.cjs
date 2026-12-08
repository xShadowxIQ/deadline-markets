
const { Connection, PublicKey, Transaction } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const { estimateSwapOutput, estimateSwapOutputNet } = require("/root/.hermes/cache/scratch/pm-amm-upstream/packages/sdk/src/math.ts");

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MARKET = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");
const CREATOR = new PublicKey("8EJdrvnfQiCpEELtAcLEX19Gdvkj2Db47egQH3SChYtn");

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

  const amountIn = 1_000_000;
  const net = estimateSwapOutputNet(x, y, lEff, amountIn, "usdcToYes");
  const gross = estimateSwapOutput(x, y, lEff, amountIn, "yes");
  console.log("helper gross:", gross.output.toFixed(0), "net:", net.output.toFixed(0), "fee:", net.fee);

  const ix = await client.ix.swap({
    signer: CREATOR,
    market: MARKET,
    direction: "usdcToYes",
    amountIn,
    minOutput: 0,
    creatorAuthority: CREATOR,
    collateralMint: USDC,
  });
  const { ComputeBudgetProgram } = require("@solana/web3.js");
  const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 })).add(ix);
  tx.feePayer = CREATOR;
  tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  const fs = require("fs");
  const path = require("path");
  const { Keypair } = require("@solana/web3.js");
  const secret = JSON.parse(fs.readFileSync(path.resolve(__dirname, ".devnet-wallet.json"), "utf8"));
  const keypair = Keypair.fromSecretKey(Uint8Array.from(secret));
  tx.signatures = [];
  tx.partialSign(keypair);
  const sim = await connection.simulateTransaction(tx, undefined, false);
  const logs = sim.value.logs || [];
  console.log("sim err:", JSON.stringify(sim.value.err));
  console.log("sim keys:", Object.keys(sim.value));
  console.log("pre/post lens:", (sim.value.preBalances||[]).length, (sim.value.postBalances||[]).length);
  console.log("logs:", logs.slice(-8).join("\n  "));
  // Read the simulated balance changes: preBalances vs postBalances give the
  // exact amounts the program moved.
  const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
  const client2 = client;
  const yesMint = client2.yesMint(MARKET);
  const userYes = getAssociatedTokenAddressSync(yesMint, CREATOR, true);
  const vault = client2.marketVault(MARKET);
  const userUsdc = getAssociatedTokenAddressSync(USDC, CREATOR, true);
  const keys = tx.message.accountKeys.map((k) => (k.pubkey ? k.pubkey : k));
  console.log("tx keys:", keys.length);
  const idx = keys.findIndex((k) => k.equals(userYes));
  const pre = sim.value.preBalances[idx], post = sim.value.postBalances[idx];
  console.log("YES ATA index", idx, "pre", pre, "post", post, "delta", post - pre);
  const vidx = keys.findIndex((k) => k.equals(vault));
  console.log("vault delta", sim.value.postBalances[vidx] - sim.value.preBalances[vidx]);
  const uidx = keys.findIndex((k) => k.equals(userUsdc));
  console.log("user USDC delta", sim.value.postBalances[uidx] - sim.value.preBalances[uidx]);
})().catch((e) => { console.error("ERR", e.message); console.error((e.stack || "").split("\n").slice(0, 4).join("\n")); process.exit(1); });
