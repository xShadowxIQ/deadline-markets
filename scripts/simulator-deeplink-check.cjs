// Verifies the simulator deep links: the query-param form and the market page's
// "Test this rule on a different date" link must both prefill the issue field.
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";
const EXTERNAL = "sparkfun-labs/pm-amm#12";

(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  try {
    await page.goto(`${APP}#/simulate?issue=${encodeURIComponent(EXTERNAL)}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".simulator-panel");
    await page.waitForTimeout(2500);
    const deepLinkValue = await page.getByLabel("Issue URL").inputValue();

    await page.goto(`${APP}#/market/202847948557821`, { waitUntil: "domcontentloaded" });
    await page.locator(".resolution-panel").waitFor();
    const link = await page.locator("a.tx-link").filter({ hasText: "Test this rule on a different date" }).getAttribute("href");
    await page.locator("a.tx-link").filter({ hasText: "Test this rule on a different date" }).click();
    await page.waitForSelector(".simulator-panel");
    await page.waitForTimeout(2500);
    const marketLinkValue = await page.getByLabel("Issue URL").inputValue();

    console.log(JSON.stringify({
      deepLinkValue,
      marketLinkHref: link,
      marketLinkValue,
      pageErrors: pageErrors.length,
    }, null, 2));
    if (!deepLinkValue.includes("pm-amm/issues/12")) throw new Error("deep link did not prefill the issue");
    if (!marketLinkValue.includes("pm-amm/issues/12")) throw new Error("market link did not prefill the issue");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(`DEEP LINK CHECK FAILED: ${error.message}`); process.exit(1); });
