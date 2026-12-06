// Measures cold-load time of the board on the live site and records which
// discovery path served it (published index, local cache, or program scan).
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";

(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => {
    const url = request.url();
    if (url.includes("markets.json") || url.includes("getProgramAccounts") || url.includes("getMultipleAccounts")) {
      requests.push(url.slice(0, 120));
    }
  });
  const started = Date.now();
  await page.goto(APP, { waitUntil: "domcontentloaded" });
  let rendered = null;
  try {
    await page.locator(".market-row").first().waitFor({ timeout: 90_000 });
    rendered = Date.now() - started;
  } catch {
    rendered = null;
  }
  const rows = await page.locator(".market-row").count();
  console.log(JSON.stringify({
    boardRenderedMs: rendered,
    rows,
    indexRequested: requests.some((url) => url.includes("markets.json")),
    programScan: requests.some((url) => url.includes("getProgramAccounts")),
    requestCount: requests.length,
  }, null, 2));
  await browser.close();
})().catch((error) => { console.error(error.message); process.exit(1); });
