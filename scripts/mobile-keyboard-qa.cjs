// Mobile + keyboard QA on the live site: narrow-viewport rendering of the key
// screens, plus keyboard reachability of the primary actions.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";
const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const HOST_CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const CHROME = process.env.CHROME_PATH || (fs.existsSync(HOST_CHROME) ? HOST_CHROME : undefined);

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const report = { generatedAt: new Date().toISOString(), target: APP, viewport: "390x844", checks: {}, notes: [] };

  try {
    console.log("step: goto home");
    await page.goto(APP, { waitUntil: "domcontentloaded" });
    console.log("step: wait for market rows");
    await page.locator(".market-row").first().waitFor({ timeout: 120_000 });
    console.log("step: market rows present");
    await page.waitForTimeout(3000);
    report.checks.mobileHomeWidthFits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await page.screenshot({ path: path.join(ARTIFACTS, "mobile-home.png"), fullPage: false, timeout: 120_000 });

    console.log("step: goto market");
    await page.goto(`${APP}#/market/202847948557821`, { waitUntil: "domcontentloaded" });
    await page.locator(".trade-panel").waitFor({ timeout: 120_000 });
    console.log("step: trade panel present");
    await page.waitForTimeout(3000);
    report.checks.mobileMarketWidthFits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await page.screenshot({ path: path.join(ARTIFACTS, "mobile-market.png"), fullPage: false, timeout: 120_000 });

    // The trade controls must be reachable and usable on a phone-sized screen.
    const buyButton = page.getByRole("button", { name: /^Buy YES$/ });
    report.checks.buyButtonVisible = await buyButton.isVisible();
    const box = await buyButton.boundingBox();
    report.buyButtonSize = box ? { width: Math.round(box.width), height: Math.round(box.height) } : null;
    report.checks.buyButtonTappable = Boolean(box && box.height >= 40 && box.width >= 80);

    // Keyboard reachability on a desktop viewport.
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    console.log("step: desktop home");
    const consoleLines = [];
    desktop.on("console", (message) => consoleLines.push(`${message.type()}: ${message.text().slice(0, 160)}`));
    desktop.on("pageerror", (error) => consoleLines.push(`pageerror: ${error.message.slice(0, 160)}`));
    await desktop.goto(APP, { waitUntil: "domcontentloaded" });
    try {
      await desktop.locator(".market-row").first().waitFor({ timeout: 45_000 });
      console.log("step: desktop rows present");
    } catch {
      console.log("step: desktop board did not render");
      console.log("desktop body:", (await desktop.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 400));
      console.log("desktop console:", consoleLines.slice(0, 8));
      throw new Error("desktop board did not render");
    }
    const focusOrder = [];
    for (let i = 0; i < 12; i += 1) {
      await desktop.keyboard.press("Tab");
      focusOrder.push(await desktop.evaluate(() => {
        const element = document.activeElement;
        if (!element) return "none";
        const label = element.getAttribute("aria-label") || element.textContent?.trim().slice(0, 40) || element.tagName;
        return `${element.tagName}:${label}`;
      }));
    }
    report.focusOrder = focusOrder;
    report.checks.keyboardReachesPrimaryAction = focusOrder.some((entry) => /new market|share on x|external demo market/i.test(entry));
    await desktop.close();

    report.checks.noPageErrors = pageErrors.length === 0;
    report.pageErrors = pageErrors;
  } finally {
    await context.close();
    await browser.close();
  }

  fs.writeFileSync(path.join(ARTIFACTS, "mobile-keyboard-qa.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch((error) => {
  console.error(`MOBILE/KEYBOARD QA FAILED: ${error.message}`);
  process.exit(1);
});
