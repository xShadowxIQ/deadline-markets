// Proves the shipped "New market" flow: a real browser, the deployed app, a
// real click on "Create on Solana", and the market that lands on devnet.
const fs = require("fs");
const path = require("path");
const bs58Module = require("bs58");
const bs58 = bs58Module.default || bs58Module;
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";
const ISSUE = "https://github.com/solana-foundation/solana-improvement-documents/issues/747";
const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const BURNER_KEY = "deadline-devnet-burner-v1";

(async () => {
  const secret = JSON.parse(fs.readFileSync(path.resolve(__dirname, ".devnet-wallet.json"), "utf8"));
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const report = { generatedAt: new Date().toISOString(), target: APP, issue: ISSUE, steps: {} };
  try {
    await page.goto(APP, { waitUntil: "domcontentloaded" });
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [BURNER_KEY, bs58.encode(Uint8Array.from(secret))]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".home-intro").waitFor();
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const pill = (await page.locator(".wallet-pill").innerText()).replace(/\n/g, " ").trim();
      if (/[1-9]\d*(\.\d+)?\s*mUSDC/.test(pill)) { report.steps.walletPill = pill; break; }
      await page.waitForTimeout(5000);
    }

    await page.getByRole("button", { name: /new market/i }).first().click();
    await page.locator(".create-modal").waitFor();
    await page.getByLabel("PUBLIC GITHUB ISSUE").fill(ISSUE);
    // The dialog checks the issue explicitly, then previews it.
    await page.getByRole("button", { name: /check issue/i }).click();
    await page.waitForTimeout(8000);
    const previewLocator = page.locator(".issue-preview");
    if (await previewLocator.count()) {
      report.steps.preview = (await previewLocator.innerText()).replace(/\n+/g, " · ");
    } else {
      report.steps.preview = "none";
      report.steps.previewError = await page.locator(".create-modal .form-error").innerText().catch(() => "none");
      throw new Error(`issue preview did not render: ${report.steps.previewError}`);
    }
    await page.screenshot({ path: path.join(ARTIFACTS, "create-flow-preview.png"), fullPage: false, timeout: 120_000 });

    // Seven days, 25 mUSDC of seed liquidity.
    await page.locator(".duration-options button", { hasText: "7 days" }).click();
    const amount = page.getByLabel("INITIAL LIQUIDITY");
    if (await amount.count()) await amount.fill("25");

    await page.getByRole("button", { name: /create on solana/i }).click();
    // The app closes the modal and navigates to the new market.
    await page.waitForFunction(() => location.hash.startsWith("#/market/"), undefined, { timeout: 180_000 });
    const hash = await page.evaluate(() => location.hash);
    report.steps.marketId = hash.replace("#/market/", "");
    report.steps.toast = await page.locator(".toast").innerText().catch(() => "");
    const error = await page.locator(".create-modal .form-error").innerText().catch(() => "");
    report.steps.createError = error;
    await page.waitForTimeout(4000);
    await page.screenshot({ path: path.join(ARTIFACTS, "create-flow-result.png"), fullPage: false, timeout: 120_000 });
    report.steps.noPageErrors = pageErrors.length === 0;
    report.pageErrors = pageErrors;
  } catch (error) {
    report.steps.failure = error.message;
    report.steps.createError = await page.locator(".create-modal .form-error").innerText().catch(() => "none");
  } finally {
    fs.writeFileSync(path.join(ARTIFACTS, "create-flow-live.json"), JSON.stringify(report, null, 2));
    await context.close();
    await browser.close();
  }

  console.log(JSON.stringify(report, null, 2));
})().catch((error) => {
  console.error(`CREATE FLOW PROOF FAILED: ${error.message}`);
  process.exit(1);
});
