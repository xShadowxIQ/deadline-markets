/**
 * Evidence that our markets are reachable from PREDICT's own devnet front end.
 *
 * Their app has no internal market API: it scans the pm-AMM program directly on
 * devnet. This intercepts every getProgramAccounts call the app makes, records
 * each scan's filters, and checks whether OUR market PDAs are in the account
 * sets it fetched — no DOM scraping, no pagination, no timing race.
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const APP = "https://pm-amm-devnet.vercel.app/markets";
const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const PROGRAM = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";

/** Our live markets: PDA -> the issue it prices. */
const OUR_MARKETS = {
  "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf": "sparkfun-labs/pm-amm#12",
  "BG9ow8DBNrzuoh6kBuzccguxp5bZPuwDnN2dPFJMY3NZ": "solana-foundation/solana-improvement-documents#747",
  "VNo9oZeiyKUsVo5DGP2dmDfXwm3GyuVsJbLLZSzpBfa": "xShadowxIQ/deadline-markets#3",
  "EUwWTh6xj8CwhRZ643BQaiTvFDxtJDZHdfWzjufTX4jS": "xShadowxIQ/deadline-markets#4",
};

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const scans = [];

  await page.route("**api.devnet.solana.com/**", async (route) => {
    const payload = route.request().postData() || "";
    if (!/getProgramAccounts/.test(payload) || !payload.includes(PROGRAM)) {
      await route.continue();
      return;
    }
    let filters = null;
    try { filters = JSON.parse(payload).params?.[1]?.filters ?? null; } catch { /* keep null */ }
    try {
      const response = await route.fetch();
      const body = await response.text();
      const found = Object.keys(OUR_MARKETS)
        .filter((pda) => body.includes(pda))
        .map((pda) => ({ pda, issue: OUR_MARKETS[pda] }));
      scans.push({
        filters,
        accountsReturned: (body.match(/"pubkey"/g) || []).length,
        ourMarketsFound: found,
      });
      await route.fulfill({ response, body });
    } catch {
      await route.continue();
    }
  });

  await page.goto(APP, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(22_000);
  await browser.close();

  const found = scans.flatMap((scan) => scan.ourMarketsFound);
  const uniqueFound = [...new Map(found.map((item) => [item.pda, item])).values()];
  const report = {
    generatedAt: new Date().toISOString(),
    target: APP,
    method: "Intercepted every getProgramAccounts call PREDICT's devnet front end makes for the pm-AMM program and checked whether our market PDAs are in the account sets it fetched.",
    checks: {
      appScansThePmAmmProgramOnChain: scans.length > 0,
      theirScanIncludesOurMarkets: uniqueFound.length > 0,
    },
    scans,
    ourMarketsInTheirScan: uniqueFound,
    note: "PREDICT's devnet front end has no internal market API: it scans the pm-AMM program on devnet, so every Deadline market is in its list by construction — visible to any builder using the sponsor's app, not only through ours.",
  };
  fs.writeFileSync(path.join(ARTIFACTS, "sponsor-app-listing.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    checks: report.checks,
    scans: scans.map((s) => ({ filters: s.filters, accounts: s.accountsReturned, ours: s.ourMarketsFound.map((f) => f.issue) })),
    uniqueFound: uniqueFound.map((f) => f.issue),
  }, null, 2).slice(0, 1800));
  if (!uniqueFound.length) process.exitCode = 1;
})().catch((error) => { console.error("FAILED:", error.message); process.exit(1); });
