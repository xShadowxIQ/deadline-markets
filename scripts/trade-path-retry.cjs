// Keeps trying the live trade proof until the public devnet RPC accepts a
// transaction from this IP. Bounded: it stops after the given number of tries.
const { execFileSync } = require("child_process");
const path = require("path");
const fs = require("fs");

const attempts = Number(process.argv[2] ?? 12);
const delayMs = Number(process.argv[3] ?? 8 * 60 * 1000);
const artifact = path.resolve(__dirname, "..", "artifacts", "trade-path-live.json");

(async () => {
for (let attempt = 1; attempt <= attempts; attempt += 1) {
  let report = {};
  try {
    execFileSync("node", [path.join(__dirname, "trade-path-proof.cjs")], { timeout: 420_000, stdio: "pipe" });
  } catch (error) {
    // The proof script writes its own report on failure.
  }
  try { report = JSON.parse(fs.readFileSync(artifact, "utf8")); } catch { report = {}; }
  const signature = report?.steps?.signature;
  console.log(`attempt ${attempt}/${attempts}: ${signature ? "SUCCESS " + signature : "failed - " + (report?.steps?.lastFailure ?? report?.steps?.failure ?? "unknown")}`);
  if (signature) {
    console.log("LIVE TRADE PROOF COMPLETE");
    process.exit(0);
  }
  if (attempt < attempts) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}
console.log("LIVE TRADE PROOF NOT COMPLETED (the public RPC kept refusing transactions from this IP)");
process.exit(2);
})();
