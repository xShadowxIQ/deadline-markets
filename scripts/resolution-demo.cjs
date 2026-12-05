// Creates a short controlled settlement demo. The issue is self-owned by design;
// this proves mechanics only and is never presented as external traction.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");

const ROOT = path.resolve(__dirname, "..");
const FILE = path.join(ROOT, "artifacts", process.env.RESOLUTION_DEMO_FILE || "resolution-demo.json");
const DURATION_SECS = Number(process.env.RESOLUTION_DEMO_SECONDS || 360);
const REPO = "xShadowxIQ/deadline-markets";
const state = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
const save = () => fs.writeFileSync(FILE, JSON.stringify(state, null, 2));

async function main() {
  if (!state.issueNumber) {
    const url = execFileSync("gh", [
      "issue", "create", "-R", REPO,
      "--title", "Controlled demo: close before the on-chain deadline",
      "--body", "This issue exists only to demonstrate Deadline's GitHub evidence check and resolution. It is intentionally self-owned and is not external traction or evidence of the cross-team incentive model.",
    ], { encoding: "utf8" }).trim();
    state.issueNumber = Number(url.match(/issues\/(\d+)/)?.[1]);
    state.issueUrl = url;
    if (!state.issueNumber) throw new Error(`Could not parse created issue URL: ${url}`);
    state.demoPurpose = "self-owned-mechanics-test-not-external-traction";
    save();
  }
  if (!state.marketPda) {
    const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"))));
    const connection = new Connection(process.env.RPC_URL || "https://api.devnet.solana.com", "confirmed");
    const client = PmAmmClient.fromProvider(
      new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" }),
      new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"),
      new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"),
    );
    const created = await client.send.createMarket({
      name: `deadline:${REPO}#${state.issueNumber}`,
      durationSecs: DURATION_SECS, initialPriceBps: 5000, depositUsdc: 10,
    });
    state.marketId = created.marketId.toString();
    state.marketPda = created.marketPda;
    state.createSignature = created.signature;
    state.wallet = wallet.publicKey.toBase58();
    const account = await client.fetchMarket(new PublicKey(created.marketPda));
    state.endTs = account.endTs.toNumber();
    state.appUrl = `https://xshadowxiq.github.io/deadline-markets/#/market/${state.marketId}`;
    save();
  }
  console.log(JSON.stringify(state, null, 2));
}

main().catch((error) => {
  console.error(`RESOLUTION DEMO SETUP FAILED: ${error.message}`);
  process.exit(1);
});
