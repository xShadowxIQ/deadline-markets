// Screenshot-driven demo capture.
//
// Playwright's video recorder captured blank white frames in this environment
// (the published video had ~34s of empty UI shots). Screenshots are
// deterministic and cannot come out blank, so the demo is rebuilt from
// captured frames plus rendered cards.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");
const bs58Module = require("bs58");
const bs58 = bs58Module.default || bs58Module;

const ROOT = path.resolve(__dirname, "..");
const APP_URL = process.env.APP_URL || "https://xshadowxiq.github.io/deadline-markets/";
const HOST_CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const CHROME = process.env.CHROME_PATH || (fs.existsSync(HOST_CHROME) ? HOST_CHROME : undefined);
const FRAMES = path.join(ROOT, "artifacts", "video-v3-frames");
const external = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/external-demo.json"), "utf8"));
const resolution = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/resolution-demo-final.json"), "utf8"));
const secret = JSON.parse(fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"));
const encodedSecret = bs58.encode(Uint8Array.from(secret));
fs.mkdirSync(FRAMES, { recursive: true });

const report = { appUrl: APP_URL, frames: [], pageErrors: [], checks: {} };

(async () => {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(({ key, value }) => {
    if (location.origin.includes("xshadowxiq.github.io") || location.origin.includes("localhost")) {
      localStorage.setItem(key, value);
    }
  }, { key: "deadline-devnet-burner-v1", value: encodedSecret });
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  page.on("pageerror", (error) => report.pageErrors.push(error.message));

  const shoot = async (name, description) => {
    const file = path.join(FRAMES, `${name}.png`);
    await page.screenshot({ path: file, timeout: 120_000 });
    const size = fs.statSync(file).size;
    report.frames.push({ name, file: path.relative(ROOT, file), description, bytes: size });
    console.log(`frame ${name} (${size} bytes)`);
  };

  try {
    // 1. The board.
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".market-row").first().waitFor();
    await page.waitForTimeout(2500);
    report.checks.boardVisible = (await page.locator("body").innerText()).includes("sparkfun-labs/pm-amm#12");
    // Frame the market rows themselves: the caption promises markets, not the hero.
    await page.locator(".market-board").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await shoot("01-board", "Market board with the external issue market");

    // 1b. Live traction panel on the board.
    await page.locator(".traction-panel").waitFor();
    // Wait for a number: either the live chain read or the audited fallback
    // (which appears with its timestamp when the RPC is busy).
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const value = await page.locator(".traction-primary strong").innerText();
      const stamped = await page.locator(".traction-stamp").count();
      if ((value && value !== "—") || stamped > 0) break;
      await page.waitForTimeout(8000);
    }
    report.checks.tractionPanelVisible = await page.locator(".traction-panel").isVisible();
    report.tractionText = (await page.locator(".traction-grid").innerText()).replace(/\n+/g, " · ");
    await page.locator(".traction-panel").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await shoot("01b-traction", "Live traction decoded from chain, with project trades excluded");

    // 2. The external market page: price, activity, LP panel.
    await page.goto(external.appUrl, { waitUntil: "domcontentloaded" });
    let tradePanelVisible = true;
    try {
      await page.locator(".trade-panel").waitFor({ timeout: 45_000 });
    } catch {
      // The public devnet RPC refused the read: the page falls back to the
      // published state. Record what a judge would see, do not fail the cut.
      tradePanelVisible = false;
      report.checks.liveMarketReadFailed = true;
      await page.locator(".not-found-summary").waitFor({ timeout: 45_000 }).catch(() => undefined);
    }
    await page.waitForTimeout(3000);
    report.checks.externalIssueVisible = (await page.locator("body").innerText()).includes("sparkfun-labs/pm-amm#12");
    await shoot("02-market", "External issue market with the pm-AMM quote");

    // 2c. With the chain unreachable, the market page must still be useful.
    {
      const offline = await context.newPage();
      await offline.route("**api.devnet.solana.com/**", (route) => route.abort());
      await offline.goto(external.appUrl, { waitUntil: "domcontentloaded" });
      await offline.waitForTimeout(9000);
      const offlineText = (await offline.locator("body").innerText()).replace(/\n+/g, " · ");
      report.checks.offlineMarketPageUseful = /deadline:/.test(offlineText) && /Trust boundary/i.test(offlineText);
      const offlineFile = path.join(FRAMES, "02c-offline.png");
      await offline.screenshot({ path: offlineFile, timeout: 120_000 });
      report.frames.push({ name: "02c-offline", file: path.relative(ROOT, offlineFile), description: "The same market with Solana unreachable: the rule, the deadline and the GitHub evidence still read", bytes: fs.statSync(offlineFile).size });
      await offline.close();
    }

    // 2b. The price-impact table: the pm-AMM's shape in numbers.
    const impact = page.locator(".impact-table").first();
    if (await impact.count()) {
      await impact.scrollIntoViewIfNeeded();
      await page.locator(".impact-table summary").first().click();
      await page.waitForTimeout(900);
      report.checks.impactTableVisible = await impact.isVisible();
      report.impactText = (await impact.innerText()).replace(/\n+/g, " · ");
      await impact.scrollIntoViewIfNeeded();
      await page.waitForTimeout(600);
      await shoot("02b-impact", "Live price-impact table: what a trade costs at each size");
    }

    // 3. Chain-derived activity.
    await page.locator(".activity-strip").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    report.checks.activityVisible = await page.locator(".activity-strip").isVisible();
    await shoot("03-activity", "Live pm-AMM activity read from chain");

    // 4. LP panel.
    await page.locator(".lp-panel").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    report.checks.lpVisible = await page.locator(".lp-panel").isVisible();
    await shoot("04-liquidity", "pm-AMM liquidity panel: pool value, daily LVR, LP position");

    // 5. Rule simulator: real GitHub evidence, real verdict.
    await page.goto(`${APP_URL}#/simulate`, { waitUntil: "domcontentloaded" });
    await page.locator(".simulator-panel").waitFor();
    await page.waitForTimeout(1200);
    await page.getByLabel("Issue URL").fill("https://github.com/xShadowxIQ/deadline-markets/issues/1");
    await page.locator(".simulator-controls select").selectOption("now");
    await page.getByRole("button", { name: /run simulation/i }).click();
    await page.locator(".simulator-verdict strong").waitFor({ timeout: 60_000 });
    report.simulatorVerdict = (await page.locator(".simulator-verdict strong").innerText()).trim();
    report.checks.simulatorVerdictShown = report.simulatorVerdict === "YES";
    await page.waitForTimeout(1500);
    await page.locator(".simulator-evidence").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await shoot("05-simulator", "Rule simulator: verdict and the GitHub events it counted");

    // 6. Settled market: on-chain resolution outcome.
    await page.goto(resolution.appUrl, { waitUntil: "domcontentloaded" });
    await page.locator(".resolution-panel").waitFor();
    await page.waitForTimeout(3000);
    await page.locator(".resolution-panel").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    await shoot("06-resolution", "Resolved market with its on-chain outcome");

    // 7. Trade tape: each swap decoded from chain.
    await page.goto(external.appUrl, { waitUntil: "domcontentloaded" });
    await page.locator(".activity-strip").waitFor();
    // The public devnet RPC rate-limits bursts; the tape retries in the app, but
    // a cold reload is the fastest way through a long stall.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await page.waitForSelector(".trade-tape li", { timeout: 45_000 });
        break;
      } catch {
        console.log(`trade tape attempt ${attempt + 1} timed out, reloading…`);
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.locator(".activity-strip").waitFor();
      }
    }
    await page.waitForSelector(".trade-tape li", { timeout: 60_000 });
    await page.locator(".trade-tape").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    report.tradeTapeRows = await page.locator(".trade-tape li").allInnerTexts();
    report.checks.tradeTapeVisible = report.tradeTapeRows.length > 0;
    await shoot("07-trade-tape", "Recent trades decoded from on-chain swap instructions");

    // 8. The simulator's create action.
    await page.goto(`${APP_URL}#/simulate`, { waitUntil: "domcontentloaded" });
    await page.locator(".simulator-panel").waitFor();
    await page.getByLabel("Issue URL").fill("https://github.com/sparkfun-labs/pm-amm/issues/12");
    await page.locator(".simulator-controls select").selectOption("now");
    await page.getByRole("button", { name: /run simulation/i }).click();
    await page.waitForSelector(".simulator-verdict strong", { timeout: 60_000 });
    await page.waitForTimeout(1500);
    report.checks.simulatorCreateActionVisible = await page.getByRole("button", { name: /create a market on this issue/i }).isVisible();
    await page.locator(".simulator-actions").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await shoot("08-simulator-action", "Simulated verdict with a one-click market action");

    // 9. Create flow with a real issue preview.
    await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
    await page.locator(".market-row").first().waitFor();
    await page.waitForTimeout(1500);
    await page.locator(".create-top").click();
    await page.locator("#issue-url").fill("https://github.com/sparkfun-labs/pm-amm/issues/12");
    await page.getByRole("button", { name: "Check issue" }).click();
    await page.locator(".issue-preview").waitFor();
    await page.waitForTimeout(1200);
    report.checks.previewVisible = (await page.locator(".issue-preview").innerText()).includes("sparkfun-labs/pm-amm#12");
    await shoot("07-create", "Creating a market from any public issue");

    if (report.pageErrors.length) throw new Error(`Page errors: ${report.pageErrors.join(" | ")}`);
  } finally {
    await context.close();
    await browser.close();
  }

  report.generatedAt = new Date().toISOString();
  fs.writeFileSync(path.join(ROOT, "artifacts/video-v3-frames.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.checks, null, 2));
})().catch((error) => { console.error(error); process.exit(1); });