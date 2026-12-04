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
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (error) => report.pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().includes("429")) report.consoleErrors.push(message.text());
    });
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    report.checks.publicAppRendered = await page.locator("h1").first().innerText();
    report.checks.desktopHasNoOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    const desktop = path.join(artifacts, "deadline-desktop.png");
    await page.screenshot({ path: desktop, fullPage: true });
    report.screenshots.push(desktop);

    await page.locator(".create-top").click();
    await page.locator("#issue-url").fill("https://github.com/xShadowxIQ/deadline-markets/issues/2");
    await page.getByRole("button", { name: "Check issue" }).click();
    await page.locator(".issue-preview").waitFor();
    report.checks.realGithubPreview = (await page.locator(".issue-preview").innerText()).replace(/\n/g, " · ");
    report.checks.createActionPresent = await page.getByRole("button", { name: "Create on Solana" }).isVisible();
    const modal = path.join(artifacts, "deadline-create-modal.png");
    await page.screenshot({ path: modal, fullPage: false });
    report.screenshots.push(modal);
    await page.getByRole("button", { name: "Close" }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    report.checks.mobileHasNoOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    report.checks.mobileViewport = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    const mobile = path.join(artifacts, "deadline-mobile.png");
    await page.screenshot({ path: mobile, fullPage: true });
    report.screenshots.push(mobile);

    report.checks.zeroPageErrors = report.pageErrors.length === 0;
    report.checks.zeroUnexpectedConsoleErrors = report.consoleErrors.length === 0;
    const required = [
      "desktopHasNoOverflow", "createActionPresent", "mobileHasNoOverflow",
      "zeroPageErrors", "zeroUnexpectedConsoleErrors",
    ];
    for (const key of required) if (!report.checks[key]) throw new Error(`Browser check failed: ${key}`);
    fs.writeFileSync(path.join(artifacts, "browser-check.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
