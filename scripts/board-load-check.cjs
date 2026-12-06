// Measures cold-load time of the board on the live site and records which
// discovery path served it (published index, local cache, or program scan).
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";

(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const requests = [];
  let programScan = false;
  page.on("request", (request) => {
    const url = request.url();
    if (url.includes("markets.json")) requests.push(url.slice(0, 120));
    // The Solana RPC is POST-based: the method name is in the body.
    const body = request.postData();
    if (body && body.includes("getProgramAccounts")) programScan = true;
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
  const report = {
    generatedAt: new Date().toISOString(),
    target: APP,
    boardRenderedMs: rendered,
    rows,
    indexRequested: requests.some((url) => url.includes("markets.json")),
    programScan,
    indexUrl: requests.find((url) => url.includes("markets.json")) ?? null,
  };
  require("fs").writeFileSync(
    require("path").join(require("path").resolve(__dirname, "..", "artifacts"), "board-load-check.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})().catch((error) => { console.error(error.message); process.exit(1); });
