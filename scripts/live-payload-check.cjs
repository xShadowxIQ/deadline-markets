#!/usr/bin/env node
/**
 * Checks that the deployed public payloads agree with the repository.
 *
 * A judge reads the live `/traction.json` and `/markets.json`, not the files
 * in git. If the deployed payload says something different from the repo - a
 * different wallet count, a different market list - the entry contradicts
 * itself where it is read first.
 *
 * The two copies are produced by the same publisher, so they agree on the
 * numbers while their timestamps differ (the deployed copy is from the last
 * Pages build). The check therefore compares the values, not the bytes.
 *
 *   node scripts/live-payload-check.cjs
 */
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const APP = "https://xshadowxiq.github.io/deadline-markets/";

const readRepo = (name) => JSON.parse(fs.readFileSync(path.join(root, "public", name), "utf8"));

const problems = [];

function compareTraction(live, repo) {
  const keys = [
    "uniqueThirdPartyWallets",
    "thirdPartySwapCount",
    "thirdPartyVolumeUsdc",
    "thirdPartyFeesUsdc",
    "projectWalletSwapCount",
    "projectVolumeUsdc",
    "projectSwapFeesUsdc",
  ];
  for (const key of keys) {
    if (JSON.stringify(live[key]) !== JSON.stringify(repo[key])) {
      problems.push(`/traction.json ${key}: deployed ${JSON.stringify(live[key])} vs repo ${JSON.stringify(repo[key])}`);
    }
  }
  console.log(
    `traction: deployed ${live.uniqueThirdPartyWallets} third-party wallets / ${live.thirdPartySwapCount} third-party swaps / ` +
      `${live.projectWalletSwapCount} project swaps (excluded)`,
  );
}

function compareMarkets(live, repo) {
  const liveIds = (live.markets || []).map((market) => market.id).sort();
  const repoIds = (repo.markets || []).map((market) => market.id).sort();
  if (JSON.stringify(liveIds) !== JSON.stringify(repoIds)) {
    problems.push(`/markets.json market list differs: deployed [${liveIds.join(", ")}] vs repo [${repoIds.join(", ")}]`);
  }
  if (live.count !== repo.count) {
    problems.push(`/markets.json count differs: deployed ${live.count} vs repo ${repo.count}`);
  }
  // Every market in the deployed index must also exclude our wallets the same way.
  for (const market of live.markets || []) {
    if ((market.traders ?? 0) !== 0) {
      problems.push(`/markets.json market ${market.id} reports ${market.traders} traders - the deployed index must apply the same exclusion list`);
    }
  }
  console.log(`markets: deployed ${live.count} markets, ids ${JSON.stringify(liveIds)}`);
}

(async () => {
  for (const name of ["traction.json", "markets.json"]) {
    const response = await fetch(`${APP}${name}`, { redirect: "follow" });
    if (!response.ok) {
      problems.push(`${name}: the deployed payload answered HTTP ${response.status}`);
      continue;
    }
    const live = await response.json();
    const repo = readRepo(name);
    if (name === "traction.json") compareTraction(live, repo);
    else compareMarkets(live, repo);
  }

  if (problems.length) {
    console.error(`LIVE PAYLOAD CHECK FAILED: ${problems.length} mismatch(es)`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log("LIVE PAYLOADS MATCH THE REPO");
})().catch((error) => {
  console.error(`LIVE PAYLOAD CHECK FAILED: ${error.message}`);
  process.exit(1);
});
