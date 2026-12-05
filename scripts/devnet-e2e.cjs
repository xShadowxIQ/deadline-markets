// Real Solana devnet integration proof. No mocks, no mainnet keys.
// Creates and trades market #1, closes its GitHub issue, resolves after expiry,
// claims winnings, then creates a seven-day open market on issue #2.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");
const { i80f48ToNumber, priceFromReserves, estimateSwapOutput } = require("@pm-amm/sdk/math");

const RPC = process.env.RPC_URL || "https://api.devnet.solana.com";
const APP = "https://pm-amm-devnet.vercel.app";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const ROOT = path.resolve(__dirname, "..");
const WALLET_FILE = path.join(__dirname, ".devnet-wallet.json");
const STATE_FILE = path.join(ROOT, "artifacts", "devnet-e2e-state.json");
const PROOF_FILE = path.join(ROOT, "artifacts", "devnet-e2e.json");
const REPO = "xShadowxIQ/deadline-markets";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () => Math.floor(Date.now() / 1000);

function loadWallet() {
  if (fs.existsSync(WALLET_FILE)) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(WALLET_FILE, "utf8"))));
  }
  const wallet = Keypair.generate();
  fs.writeFileSync(WALLET_FILE, JSON.stringify(Array.from(wallet.secretKey)), { mode: 0o600 });
  console.log(`Created devnet-only wallet ${wallet.publicKey.toBase58()}`);
  return wallet;
}

function loadState() {
  return fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : {};
}
const state = loadState();
function save() {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function usdcBalance(connection, owner) {
  try {
    const ata = getAssociatedTokenAddressSync(USDC_MINT, owner);
    return Number((await connection.getTokenAccountBalance(ata)).value.uiAmount || 0);
  } catch { return 0; }
}

async function fund(connection, owner) {
  const usdc = await usdcBalance(connection, owner);
  const sol = (await connection.getBalance(owner)) / LAMPORTS_PER_SOL;
  console.log(`Balances: ${sol.toFixed(4)} SOL · ${usdc.toFixed(2)} mUSDC`);
  if (usdc >= 110 && sol >= 0.12) return;
  console.log("Requesting supported PREDICT devnet faucet funds once…");
  const response = await fetch(`${APP}/api/faucet`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: owner.toBase58() }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`PREDICT faucet refused funding (${response.status}): ${body.error}`);
  console.log(`Faucet: ${body.signature} · ${body.amount} mUSDC · ${body.sol || 0} SOL`);
  await connection.confirmTransaction(body.signature, "confirmed");
  if ((await connection.getBalance(owner)) < 0.12 * LAMPORTS_PER_SOL) {
    console.log("Requesting public devnet SOL airdrop to cover market rent…");
    const signature = await connection.requestAirdrop(owner, LAMPORTS_PER_SOL);
    await connection.confirmTransaction(signature, "confirmed");
  }
  const afterUsdc = await usdcBalance(connection, owner);
  const afterSol = (await connection.getBalance(owner)) / LAMPORTS_PER_SOL;
  if (afterUsdc < 110 || afterSol < 0.12) {
    throw new Error(`Insufficient devnet funds after supported funding paths: ${afterSol} SOL · ${afterUsdc} mUSDC`);
  }
}

function currentState(market) {
  const endTs = market.endTs.toNumber();
  const lEff = i80f48ToNumber(market.lZero) * Math.sqrt(Math.max(endTs - now(), 1));
  const x = i80f48ToNumber(market.reserveYes);
  const y = i80f48ToNumber(market.reserveNo);
  return { x, y, lEff, price: priceFromReserves(x, y, lEff) };
}

async function main() {
  const connection = new Connection(RPC, "confirmed");
  const wallet = loadWallet();
  state.wallet = wallet.publicKey.toBase58();
  save();
  await fund(connection, wallet.publicKey);
  const provider = new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);

  if (!state.marketPda) {
    console.log("Creating six-minute market on issue #1 with 50 mUSDC…");
    const created = await client.send.createMarket({
      name: `deadline:${REPO}#1`, durationSecs: 360, initialPriceBps: 5000, depositUsdc: 50,
    });
    state.marketId = created.marketId.toString();
    state.marketPda = created.marketPda;
    state.createSignature = created.signature;
    const account = await client.fetchMarket(new PublicKey(created.marketPda));
    state.endTs = account.endTs.toNumber();
    save();
    console.log(`Created market #${state.marketId}: ${created.signature}`);
  }
  const market = new PublicKey(state.marketPda);

  if (!state.tradeSignature) {
    const account = await client.fetchMarket(market);
    const current = currentState(account);
    const amountIn = 5_000_000;
    const estimate = estimateSwapOutput(current.x, current.y, current.lEff, amountIn * 0.98, "yes");
    const minOut = Math.floor(estimate.output * 0.99);
    console.log(`Buying YES with 5 mUSDC · minimum output ${minOut} raw units…`);
    state.tradeSignature = await client.send.swap(market, "usdcToYes", amountIn, minOut);
    save();
    console.log(`Trade confirmed: ${state.tradeSignature}`);
  }

  if (!state.issueClosedAt) {
    const issue = await (await fetch(`https://api.github.com/repos/${REPO}/issues/1`)).json();
    if (issue.state === "open") {
      console.log("Closing issue #1 only after the confirmed trade…");
      execFileSync("gh", ["issue", "close", "1", "-R", REPO, "--reason", "completed"], { stdio: "inherit" });
    }
    let closed;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      closed = await (await fetch(`https://api.github.com/repos/${REPO}/issues/1`)).json();
      if (closed.state === "closed" && closed.closed_at) break;
      await sleep(1000 * (attempt + 1));
    }
    if (!closed || closed.state !== "closed" || !closed.closed_at) {
      throw new Error("GitHub issue close was not readable after 8 verification attempts");
    }
    state.issueClosedAt = closed.closed_at;
    save();
    if (Math.floor(Date.parse(closed.closed_at) / 1000) > state.endTs) {
      throw new Error("Issue closed after the market deadline; refusing to claim a valid YES proof");
    }
  }

  if (!state.resolveSignature) {
    while (now() <= state.endTs + 2) {
      const remaining = state.endTs + 2 - now();
      console.log(`Waiting for on-chain deadline: ${remaining}s remaining…`);
      await sleep(Math.min(20_000, Math.max(remaining * 1000, 1000)));
    }
    const account = await client.fetchMarket(market);
    if (!account.resolved) {
      console.log("Resolving YES from the verified GitHub close timestamp…");
      state.resolveSignature = await client.send.resolveMarket(market, "yes");
      save();
    } else {
      if (account.winningSide !== 1) throw new Error("Market was resolved by someone else with a different outcome");
      state.resolveSignature = "already-resolved-on-chain";
      save();
    }
    console.log(`Resolution: ${state.resolveSignature}`);
  }

  if (!state.claimSignature) {
    console.log("Claiming the YES position…");
    state.claimSignature = await client.send.claimWinnings(market);
    save();
    console.log(`Claim: ${state.claimSignature}`);
  }

  const resolved = await client.fetchMarket(market);
  if (!resolved.resolved || resolved.winningSide !== 1) throw new Error("Final chain state is not resolved YES");
  const yesAta = getAssociatedTokenAddressSync(client.yesMint(market), wallet.publicKey);
  let yesRemaining = 0;
  try { yesRemaining = Number((await connection.getTokenAccountBalance(yesAta)).value.amount); } catch {}
  if (yesRemaining !== 0) throw new Error(`Claim incomplete: ${yesRemaining} YES base units remain`);

  if (!state.openDemoPda) {
    console.log("Creating seven-day OPEN demo market on issue #2…");
    const demo = await client.send.createMarket({
      name: `deadline:${REPO}#2`, durationSecs: 7 * 86_400, initialPriceBps: 5000, depositUsdc: 50,
    });
    state.openDemoId = demo.marketId.toString();
    state.openDemoPda = demo.marketPda;
    state.openDemoSignature = demo.signature;
    save();
    console.log(`Open demo market #${state.openDemoId}: ${demo.signature}`);
  }

  const proof = {
    verifiedAt: new Date().toISOString(), network: "devnet", wallet: state.wallet,
    issue: `https://github.com/${REPO}/issues/1`, issueClosedAt: state.issueClosedAt,
    marketId: state.marketId, marketPda: state.marketPda, endTs: state.endTs,
    createSignature: state.createSignature, tradeSignature: state.tradeSignature,
    resolveSignature: state.resolveSignature, claimSignature: state.claimSignature,
    finalWinningSide: "YES", yesRemaining,
    finalUsdcBalance: await usdcBalance(connection, wallet.publicKey),
    openDemo: {
      issue: `https://github.com/${REPO}/issues/2`, marketId: state.openDemoId,
      marketPda: state.openDemoPda, createSignature: state.openDemoSignature,
    },
    appUrl: `https://xshadowxiq.github.io/deadline-markets/#/market/${state.marketId}`,
  };
  fs.writeFileSync(PROOF_FILE, JSON.stringify(proof, null, 2));
  console.log(`\nVERIFIED FULL DEVNET CYCLE\n${JSON.stringify(proof, null, 2)}`);
}

main().catch((error) => {
  console.error(`\nDEVNET TEST BLOCKED OR FAILED: ${error.message}`);
  console.error(`Progress is saved in ${STATE_FILE}; rerun to resume without recreating completed steps.`);
  process.exit(1);
});
