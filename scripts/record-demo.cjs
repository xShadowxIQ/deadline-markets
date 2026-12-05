const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");
const bs58Module = require("bs58");
const bs58 = bs58Module.default || bs58Module;

const ROOT = path.resolve(__dirname, "..");
const APP_URL = process.env.APP_URL || "https://xshadowxiq.github.io/deadline-markets/";
const HOST_CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const CHROME = process.env.CHROME_PATH || (fs.existsSync(HOST_CHROME) ? HOST_CHROME : undefined);
const proof = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/devnet-e2e.json"), "utf8"));
const secret = JSON.parse(fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"));
const encodedSecret = bs58.encode(Uint8Array.from(secret));
const rawDir = path.join(ROOT, "artifacts/video-raw");
fs.mkdirSync(rawDir, { recursive: true });

(async () => {
  console.log("recorder: launching Chromium");
  const browser = await chromium.launch({
    executablePath: CHROME, headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--renderer-process-limit=1"],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: rawDir, size: { width: 1280, height: 720 } },
  });
  await context.addInitScript(({ key, value }) => {
    if (location.origin.includes("xshadowxiq.github.io") || location.origin.includes("localhost")) {
      localStorage.setItem(key, value);
    }
  }, { key: "deadline-devnet-burner-v1", value: encodedSecret });
  const page = await context.newPage();
  console.log("recorder: context and video ready");
  page.setDefaultTimeout(90_000);
  const report = { appUrl: APP_URL, pageErrors: [], tradeLink: null, checks: {} };
  page.on("pageerror", (error) => report.pageErrors.push(error.message));
  try {
    console.log("recorder: loading home");
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".market-row").first().waitFor();
    console.log("recorder: market list visible");
    await page.waitForTimeout(3500);
    report.checks.marketListVisible = await page.locator(".market-row").count();

    console.log("recorder: opening live demo", proof.openDemo.marketId);
    await page.goto(`${APP_URL}#/market/${proof.openDemo.marketId}`, { waitUntil: "domcontentloaded" });
    await page.locator(".trade-panel").waitFor();
    console.log("recorder: submitting UI trade");
    await page.waitForTimeout(2000);
    await page.locator("button.side-no").click();
    await page.getByLabel("Trade amount").fill("1");
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Buy NO", exact: true }).click();
    const txLink = page.locator(".tx-link").filter({ hasText: "Last transaction" });
    await txLink.waitFor();
    console.log("recorder: UI trade confirmed");
    report.tradeLink = await txLink.getAttribute("href");
    report.checks.realUiTradeConfirmed = report.tradeLink.includes("solscan.io/tx/");
    await page.waitForTimeout(2500);

    await page.goto(`${APP_URL}#/market/${proof.marketId}`, { waitUntil: "domcontentloaded" });
    await page.locator(".hero-result.yes").waitFor();
    report.checks.resolvedYesVisible = true;
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(ROOT, "artifacts/deadline-resolved.png"), fullPage: true });

    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    await page.waitForTimeout(2000);
    if (report.pageErrors.length) throw new Error(`Page errors: ${report.pageErrors.join(" | ")}`);
    if (!report.checks.realUiTradeConfirmed) throw new Error("No confirmed UI trade link");
  } catch (error) {
    console.error("recorder: failed at", page.url());
    console.error(await page.locator("body").innerText());
    throw error;
  } finally {
    console.log("recorder: finalizing video");
    const video = page.video();
    await context.close();
    if (video) {
      const recorded = await video.path();
      fs.copyFileSync(recorded, path.join(ROOT, "artifacts/deadline-demo.webm"));
      report.video = path.join(ROOT, "artifacts/deadline-demo.webm");
    }
    await browser.close();
  }
  fs.writeFileSync(path.join(ROOT, "artifacts/demo-browser-check.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch((error) => { console.error(error); process.exit(1); });
