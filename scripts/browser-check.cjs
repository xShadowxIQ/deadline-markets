const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const APP_URL = process.env.APP_URL || "https://xshadowxiq.github.io/deadline-markets/";
const CHROME = process.env.CHROME_PATH || "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const artifacts = path.resolve(__dirname, "../artifacts");
fs.mkdirSync(artifacts, { recursive: true });

(async () => {
  if (!fs.existsSync(CHROME)) throw new Error(`Chromium not found: ${CHROME}`);
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
      "--disable-background-networking", "--renderer-process-limit=1",
      "--js-flags=--max-old-space-size=256",
    ],
  });
  const report = { appUrl: APP_URL, checks: {}, pageErrors: [], consoleErrors: [], screenshots: [] };
  let faucetCalls = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (error) => report.pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().includes("429")) report.consoleErrors.push(message.text());
    });
    if (process.env.SIMULATE_FAUCET_CAP === "1") {
      await page.route("https://pm-amm-devnet.vercel.app/api/faucet", (route) => {
        faucetCalls += 1;
        return route.fulfill({
          status: 429, contentType: "application/json",
          body: JSON.stringify({ error: "The faucet hit its daily cap — try again in 60 min" }),
        });
      });
    }
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    if (process.env.SIMULATE_FAUCET_CAP === "1") await page.locator(".network-banner").waitFor();
    report.checks.publicAppRendered = await page.locator("h1").first().innerText();
    await page.locator(".market-row").first().waitFor();
    report.checks.openMarketVisible = await page.locator(".market-row").first().innerText();
    await page.getByRole("tab", { name: "Resolved" }).click();
    await page.locator(".market-row").filter({ hasText: "MARKET #233482415536131" }).waitFor();
    report.checks.resolvedYesMarketVisible = true;
    await page.getByRole("tab", { name: /^Open/ }).click();
    report.checks.desktopHasNoOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    if (!process.env.SKIP_SCREENSHOTS) {
      const desktop = path.join(artifacts, "deadline-desktop.png");
      await page.screenshot({ path: desktop, fullPage: true, timeout: 120_000 });
      report.screenshots.push(desktop);
    }

    if (process.env.SIMULATE_FAUCET_CAP === "1") {
      const beforeRetry = faucetCalls;
      await page.getByRole("button", { name: "Retry funding" }).click();
      await page.waitForTimeout(1000);
      report.checks.retryTriggersFaucet = faucetCalls > beforeRetry;
    }
    await page.locator(".create-top").click();
    await page.locator("#issue-url").fill("https://github.com/xShadowxIQ/deadline-markets/issues/2");
    await page.getByRole("button", { name: "Check issue" }).click();
    await page.locator(".issue-preview").waitFor();
    report.checks.realGithubPreview = (await page.locator(".issue-preview").innerText()).replace(/\n/g, " · ");
    report.checks.createActionPresent = await page.getByRole("button", { name: "Create on Solana" }).isVisible();
    if (await page.locator(".network-banner").count()) {
      report.checks.manualFundingFallback = {
        copyAddress: await page.getByRole("button", { name: "Copy wallet address" }).isVisible(),
        officialFaucet: await page.getByRole("link", { name: "Get devnet SOL" }).isVisible(),
        retry: await page.getByRole("button", { name: "Retry funding" }).isVisible(),
      };
    }
    if (!process.env.SKIP_SCREENSHOTS) {
      const modal = path.join(artifacts, "deadline-create-modal.png");
      await page.screenshot({ path: modal, fullPage: false, timeout: 120_000 });
      report.screenshots.push(modal);
    }
    await page.getByRole("button", { name: "Close" }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    report.checks.mobileHasNoOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    report.checks.mobileViewport = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    if (!process.env.SKIP_SCREENSHOTS) {
      const mobile = path.join(artifacts, "deadline-mobile.png");
      await page.screenshot({ path: mobile, fullPage: true, timeout: 120_000 });
      report.screenshots.push(mobile);
    }

    report.checks.zeroPageErrors = report.pageErrors.length === 0;
    report.checks.zeroUnexpectedConsoleErrors = report.consoleErrors.length === 0;
    const required = [
      "desktopHasNoOverflow", "openMarketVisible", "resolvedYesMarketVisible", "createActionPresent", "mobileHasNoOverflow",
      "zeroPageErrors", "zeroUnexpectedConsoleErrors",
    ];
    for (const key of required) if (!report.checks[key]) throw new Error(`Browser check failed: ${key}`);
    if (process.env.SIMULATE_FAUCET_CAP === "1" && (!report.checks.retryTriggersFaucet || Object.values(report.checks.manualFundingFallback || {}).some((value) => !value))) {
      throw new Error("Browser check failed: manualFundingFallback");
    }
    fs.writeFileSync(path.join(artifacts, "browser-check.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
