// Live verification of the simulator → market funnel on the deployed site:
// run a simulation on a real issue, then open the market form prefilled.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";
const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const HOST_CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const CHROME = process.env.CHROME_PATH || (fs.existsSync(HOST_CHROME) ? HOST_CHROME : undefined);
const ISSUE = "https://github.com/sparkfun-labs/pm-amm/issues/12";

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  try {
    await page.goto(`${APP}#/simulate`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".simulator-panel");
    await page.getByLabel("Issue URL").fill(ISSUE);
    await page.getByRole("button", { name: /run simulation/i }).click();
    await page.waitForSelector(".simulator-verdict strong", { timeout: 45_000 });
    const verdict = (await page.locator(".simulator-verdict strong").innerText()).trim();

    const cta = page.getByRole("button", { name: /create a market on this issue/i });
    const ctaVisible = await cta.isVisible();
    await cta.click();
    await page.waitForSelector("#issue-url", { timeout: 20_000 });
    const prefilled = await page.locator("#issue-url").inputValue();
    const shot = path.join(ARTIFACTS, "simulator-to-market.png");
    await page.screenshot({ path: shot, fullPage: false, timeout: 120_000 });

    const report = {
      generatedAt: new Date().toISOString(),
      target: `${APP}#/simulate`,
      methodology: "Live browser run against the deployed app and the real GitHub REST API: simulate a real issue, then use the in-panel action to open the market form and check the issue URL was prefilled.",
      issue: ISSUE,
      verdict,
      checks: {
        simulationRan: verdict === "NO" || verdict === "YES",
        createActionVisible: ctaVisible,
        marketFormOpenedPrefilled: prefilled === ISSUE,
        noPageErrors: pageErrors.length === 0,
      },
      prefilledIssueUrl: prefilled,
      screenshot: path.relative(path.resolve(__dirname, ".."), shot),
      pageErrors,
    };
    fs.writeFileSync(path.join(ARTIFACTS, "simulator-funnel-live.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    const failed = Object.entries(report.checks).filter(([, value]) => !value);
    if (failed.length) throw new Error(`Funnel live checks failed: ${failed.map(([key]) => key).join(", ")}`);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(`FUNNEL LIVE CHECK FAILED: ${error.message}`);
  process.exit(1);
});
