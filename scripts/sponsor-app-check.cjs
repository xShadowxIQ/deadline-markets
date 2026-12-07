// Evidence that our markets are listed in PREDICT's own devnet app — the
// sponsor's front end, which every builder on this program uses.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const APP = "https://pm-amm-devnet.vercel.app/markets";
const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(APP, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(15_000);
  const text = (await page.locator("body").innerText()).replace(/\n+/g, " | ");
  const report = {
    generatedAt: new Date().toISOString(),
    target: APP,
    checks: {
      listsDeadlineRules: /deadline:/.test(text),
      listsThePmdammIssueMarket: /pm-amm#12/.test(text),
      listsTheSimdMarket: /solana-improvement-documents#747/.test(text),
    },
    note: "PREDICT's own devnet front end lists every market on the program, so both Deadline markets are visible to every builder using it — not only through our app.",
    totals: (text.match(/MKTS\s*([\d,]+)\s*([\d,]+ active)/) ?? []).slice(1).join(" / ") || null,
  };
  await page.screenshot({ path: path.join(ARTIFACTS, "sponsor-app-listing.png"), fullPage: false, timeout: 120_000 });
  await browser.close();
  fs.writeFileSync(path.join(ARTIFACTS, "sponsor-app-listing.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch((error) => { console.error("FAILED:", error.message); process.exit(1); });
