
/** The quote a visitor sees right now for 1 mUSDC on the external market. */
const { Connection, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MARKET = new PublicKey("6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf");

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

  // The pm-AMM curve, ported from the oracle (src/lib/pm-amm-helpers.ts).
  const { phi, capitalPhi } = require("@pm-amm/sdk/math");
  const base = (u) => u * capitalPhi(u) + phi(u);
  const solveU = (f, target, increasing) => {
    let lo = -40, hi = 40;
    for (let i = 0; i < 200; i += 1) {
      const mid = (lo + hi) / 2;
      if (increasing ? f(mid) < target : f(mid) > target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const xFromY = (yy, LL) => yy - LL * solveU(base, yy / LL, true);
  const amountIn = 1_000_000;
  const feeIn = Math.floor((amountIn * 200) / 10_000);
  const netIn = amountIn - feeIn;
  const xNew = xFromY(y + netIn, L);
  const gross = netIn + (x - xNew);
  const minReceived = Math.floor((gross * 9900) / 10000);
  console.log(JSON.stringify({
    at: new Date(nowSecs * 1000).toISOString(),
    youReceive: Number(gross.toFixed(3)),
    fee: feeIn / 1e6,
    minReceived: Number((minReceived / 1e6).toFixed(3)),
    payoutIfYesWins: Number((gross / 1e6).toFixed(3)),
  }));
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
