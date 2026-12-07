const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const APP_URL = process.env.APP_URL || "https://xshadowxiq.github.io/deadline-markets/";
const HOST_CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const CHROME = process.env.CHROME_PATH || (fs.existsSync(HOST_CHROME) ? HOST_CHROME : undefined);
const artifacts = path.resolve(__dirname, "../artifacts");
fs.mkdirSync(artifacts, { recursive: true });

(async () => {
  if (CHROME && !fs.existsSync(CHROME)) throw new Error(`Chromium not found: ${CHROME}`);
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
    if (process.env.TEST_CREATE_RACE === "1") {
      const issue = (number, title) => ({
        title, state: "open", closed_at: null,
        html_url: `https://github.com/xShadowxIQ/deadline-markets/issues/${number}`,
        updated_at: "2026-12-04T12:00:00Z", user: { login: "xShadowxIQ" },
      });
      await page.route("https://api.github.com/repos/xShadowxIQ/deadline-markets/issues/1", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1800));
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(issue(1, "STALE ISSUE MUST NOT APPEAR")) });
      });
      await page.route("https://api.github.com/repos/xShadowxIQ/deadline-markets/issues/2", (route) => route.fulfill({
        status: 200, contentType: "application/json", body: JSON.stringify(issue(2, "Ship a dispute-protected resolution adapter")),
      }));
    }
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    if (process.env.SIMULATE_FAUCET_CAP === "1") {
      // The wallet funds on demand, so the simulated cap only bites after a
      // funding attempt: ask for one, then expect the fallback banner.
      await page.goto(`${APP_URL}#/market/202847948557821`, { waitUntil: "domcontentloaded" });
      await page.locator(".trade-panel").waitFor();
      const fundButton = page.getByRole("button", { name: /fund my test wallet now/i });
      if (await fundButton.count()) {
        await fundButton.first().click();
      } else {
        await page.getByRole("button", { name: /^Buy YES$/ }).click();
      }
      await page.locator(".network-banner").waitFor({ timeout: 90_000 });
    }
    report.checks.publicAppRendered = await page.locator("h1").first().innerText();
    await page.locator(".market-row").first().waitFor();
    report.checks.openMarketVisible = await page.locator(".market-row").first().innerText();
    await page.getByRole("tab", { name: "Resolved" }).click();
    await page.locator(".market-row").filter({ hasText: "MARKET #233482415536131" }).waitFor();
    report.checks.resolvedYesMarketVisible = true;
    await page.getByRole("tab", { name: /^Open/ }).click();
    report.checks.desktopHasNoOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    report.checks.judgePathLink = await page.getByRole("link", { name: /external demo market/i }).isVisible();
    report.checks.tractionPanel = await page.locator(".traction-panel").isVisible();
    report.checks.tractionExcludesProjectWallet = await page.getByText(/project wallet \(excluded\)/i).isVisible();
    report.checks.simulatorLink = await page.getByRole("link", { name: /test the resolution rule/i }).isVisible();
    report.checks.pmAmmSection = await page.locator("#why-pmamm").isVisible();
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
    if (process.env.TEST_CREATE_RACE === "1") {
      await page.locator("#issue-url").fill("https://github.com/xShadowxIQ/deadline-markets/issues/1");
      await page.getByRole("button", { name: "Check issue" }).click();
      await page.locator("#issue-url").fill("https://github.com/xShadowxIQ/deadline-markets/issues/2");
      await page.waitForTimeout(2400);
      report.checks.stalePreviewRejected = (await page.locator(".issue-preview").count()) === 0;
      if (!report.checks.stalePreviewRejected) throw new Error("Stale issue preview won the URL edit race");
    } else {
      await page.locator("#issue-url").fill("https://github.com/xShadowxIQ/deadline-markets/issues/2");
    }
    await page.getByRole("button", { name: "Check issue" }).click();
    await page.locator(".issue-preview").waitFor();
    report.checks.realGithubPreview = (await page.locator(".issue-preview").innerText()).replace(/\n/g, " · ");
    report.checks.createActionPresent = await page.getByRole("button", { name: "Create on Solana" }).isVisible();
    if (await page.locator(".network-banner").count()) {
      report.checks.manualFundingFallback = {
        copyAddress: await page.getByRole("button", { name: "Copy wallet address" }).isVisible(),
        officialFaucet: await page.getByRole("link", { name: "Get devnet SOL" }).isVisible(),
        predictFaucet: await page.getByRole("link", { name: "Get test mUSDC" }).isVisible(),
        predictFaucetApp: await page.getByRole("link", { name: "Get test mUSDC" }).evaluate((link) => link.href === "https://pm-amm-devnet.vercel.app/markets"),
        faucetInstructions: await page.getByText(/connect a wallet and choose \$FAUCET_mUSDC/).isVisible(),
        faucetNamesTheFeeNeed: await page.getByText(/needs a little devnet SOL for the network fee/i).isVisible(),
        judgeGuidance: await page.getByText(/If the PREDICT faucet is down or rate-limited/).isVisible(),
        retry: await page.getByRole("button", { name: "Retry funding" }).isVisible(),
      };
    }
    if (!process.env.SKIP_SCREENSHOTS) {
      const modal = path.join(artifacts, "deadline-create-modal.png");
      await page.screenshot({ path: modal, fullPage: false, timeout: 120_000 });
      report.screenshots.push(modal);
    }
    await page.getByRole("button", { name: "Close" }).click();

    await page.goto(`${APP_URL}#/market/161751696497201`, { waitUntil: "domcontentloaded" });
    // The trust copy must be present whether the page is the live market or the
    // published fallback shown while the public RPC is busy.
    await page.locator(".resolution-limitations").waitFor({ timeout: 90_000 });
    report.checks.trustBoundaryCopy = await page.getByText(/cannot stop the creator submitting something else on-chain/).isVisible();
    report.checks.noResolutionGapCopy = await page.getByText(/If the creator never resolves, this market stays unsettled/).isVisible();
    report.checks.activityStrip = await page.locator(".activity-strip").isVisible();
    report.checks.shareControls = await page.getByRole("link", { name: /share on x/i }).isVisible();
    report.checks.lpPanel = await page.locator(".lp-panel").isVisible();

    // The trade tape needs a market that actually traded: the external demo market.
    // A throttled public RPC is not a product failure: the page must then show
    // its explicit fallback. Only a page that shows neither is a real defect.
    await page.goto(`${APP_URL}#/market/202847948557821`, { waitUntil: "domcontentloaded" });
    await page.locator(".activity-strip").waitFor();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        // Wait for an OUTCOME: a tape row, or the explicit fallback message.
        // The "Reading…" line is not an outcome.
        await page.waitForFunction(() => (
          document.querySelector(".trade-tape li") !== null
          || /Live activity is unavailable right now/i.test(document.body.innerText)
        ), undefined, { timeout: 45_000 });
        break;
      } catch {
        if (attempt === 2) break;
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.locator(".activity-strip").waitFor();
      }
    }
    const tapeRows = await page.locator(".trade-tape li").allInnerTexts();
    report.checks.tradeTapeRows = tapeRows.length;
    report.checks.tradeTapeHasDirection = tapeRows.length === 0
      ? true // no tape rendered: the fallback (if shown) is the contract
      : tapeRows.some((row) => /USDC → (YES|NO)|YES → USDC|NO → USDC/.test(row));
    const tapeFallback = await page.getByText(/Live activity is unavailable right now/i).isVisible().catch(() => false);
    report.checks.tradeTapeFallbackShown = tapeFallback;
    report.checks.tradeTape = tapeRows.length > 0 || tapeFallback;
    if (tapeRows.length === 0 && !tapeFallback) {
      throw new Error("Browser check failed: trade tape never rendered and no honest fallback was shown");
    }
    await page.goto(`${APP_URL}#/market/161751696497201`, { waitUntil: "domcontentloaded" });
    await page.locator(".resolution-limitations").waitFor();

    await page.goto(`${APP_URL}#/simulate`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".simulator-panel");
    report.checks.simulatorPanel = await page.locator(".simulator-panel").isVisible();
    report.checks.simulatorControls = await page.getByRole("button", { name: /run simulation/i }).isVisible();
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    if (process.env.SIMULATE_FAUCET_CAP === "1") {
      // The wallet funds on demand, so the simulated cap only bites after a
      // funding attempt: ask for one, then expect the fallback banner.
      await page.goto(`${APP_URL}#/market/202847948557821`, { waitUntil: "domcontentloaded" });
      await page.locator(".trade-panel").waitFor();
      const fundButton = page.getByRole("button", { name: /fund my test wallet now/i });
      if (await fundButton.count()) {
        await fundButton.first().click();
      } else {
        await page.getByRole("button", { name: /^Buy YES$/ }).click();
      }
      await page.locator(".network-banner").waitFor({ timeout: 90_000 });
    }
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const mobileLayout = await page.evaluate(() => ({
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      hasNoOverflow: document.documentElement.scrollWidth <= innerWidth,
    }));
    report.checks.mobileHasNoOverflow = mobileLayout.hasNoOverflow;
    report.checks.mobileViewport = { width: mobileLayout.width, documentWidth: mobileLayout.documentWidth };
    if (!report.checks.mobileHasNoOverflow) {
      report.mobileOverflowElements = await page.evaluate(() => [...document.querySelectorAll("body *")]
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.right > innerWidth + 1 || rect.left < -1;
        })
        .slice(0, 12)
        .map((element) => ({
          tag: element.tagName,
          className: typeof element.className === "string" ? element.className : "",
          text: element.textContent?.trim().slice(0, 100),
          left: Math.round(element.getBoundingClientRect().left),
          right: Math.round(element.getBoundingClientRect().right),
        })));
    }
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    if (process.env.SIMULATE_FAUCET_CAP === "1") {
      // The wallet funds on demand, so the simulated cap only bites after a
      // funding attempt: ask for one, then expect the fallback banner.
      await page.goto(`${APP_URL}#/market/202847948557821`, { waitUntil: "domcontentloaded" });
      await page.locator(".trade-panel").waitFor();
      const fundButton = page.getByRole("button", { name: /fund my test wallet now/i });
      if (await fundButton.count()) {
        await fundButton.first().click();
      } else {
        await page.getByRole("button", { name: /^Buy YES$/ }).click();
      }
      await page.locator(".network-banner").waitFor({ timeout: 90_000 });
    }
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const smallMobileLayout = await page.evaluate(() => ({
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      hasNoOverflow: document.documentElement.scrollWidth <= innerWidth,
    }));
    report.checks.smallMobileHasNoOverflow = smallMobileLayout.hasNoOverflow;
    report.checks.smallMobileViewport = { width: smallMobileLayout.width, documentWidth: smallMobileLayout.documentWidth };
    if (!process.env.SKIP_SCREENSHOTS) {
      const mobile = path.join(artifacts, "deadline-mobile.png");
      await page.screenshot({ path: mobile, fullPage: true, timeout: 120_000 });
      report.screenshots.push(mobile);
    }

    report.checks.zeroPageErrors = report.pageErrors.length === 0;
    report.checks.zeroUnexpectedConsoleErrors = report.consoleErrors.length === 0;
    fs.writeFileSync(path.join(artifacts, "browser-check.json"), JSON.stringify(report, null, 2));
    const required = [
      "desktopHasNoOverflow", "openMarketVisible", "resolvedYesMarketVisible", "createActionPresent", "mobileHasNoOverflow", "smallMobileHasNoOverflow",
      "zeroPageErrors", "zeroUnexpectedConsoleErrors", "trustBoundaryCopy", "noResolutionGapCopy", "judgePathLink", "pmAmmSection", "activityStrip", "shareControls", "lpPanel", "simulatorLink", "simulatorPanel", "simulatorControls", "tradeTape", "tradeTapeHasDirection", "tractionPanel", "tractionExcludesProjectWallet",
    ];
    for (const key of required) if (!report.checks[key]) throw new Error(`Browser check failed: ${key}`);
    if (process.env.SIMULATE_FAUCET_CAP === "1" && (!report.checks.retryTriggersFaucet || Object.values(report.checks.manualFundingFallback || {}).some((value) => !value))) {
      throw new Error("Browser check failed: manualFundingFallback");
    }
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });