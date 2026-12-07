// End-to-end proof of the shipped trade path: a real browser, the deployed
// app, a real Buy YES click, and the resulting on-chain signature.
const fs = require("fs");
const path = require("path");
const bs58Module = require("bs58");
const bs58 = bs58Module.default || bs58Module;
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";
const MARKET = "202847948557821";
const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const BURNER_KEY = "deadline-devnet-burner-v1";

(async () => {
  const secret = JSON.parse(fs.readFileSync(path.resolve(__dirname, ".devnet-wallet.json"), "utf8"));
  const secretBase58 = bs58.encode(Uint8Array.from(secret));

  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const report = { generatedAt: new Date().toISOString(), target: `${APP}#/market/${MARKET}`, steps: {} };
  try {
    await page.goto(`${APP}#/market/${MARKET}`, { waitUntil: "domcontentloaded" });
    // Use the project's devnet wallet so the trade has funds (the shared faucet
    // is capped, and this wallet's trades are excluded from traction).
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [BURNER_KEY, secretBase58]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".trade-panel").waitFor({ timeout: 90_000 });

    // The wallet pill must show a real balance before we trade.
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const pill = (await page.locator(".wallet-pill").innerText()).replace(/\n/g, " ").trim();
      if (/[1-9]\d*(\.\d+)?\s*mUSDC/.test(pill)) { report.steps.walletPill = pill; break; }
      await page.waitForTimeout(5000);
    }

    await page.getByLabel("Trade amount").fill("1");
    await page.waitForTimeout(2500);
    report.steps.quote = (await page.locator(".quote-box").innerText()).replace(/\n+/g, " · ");
    await page.screenshot({ path: path.join(ARTIFACTS, "trade-path-before.png"), fullPage: false, timeout: 120_000 });

    // The public devnet RPC rate-limits bursts: retry the click while it is busy.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await page.getByRole("button", { name: /^Buy YES$/ }).click();
      // The success link lives inside the trade panel; other panels have links too.
      const receipt = page.locator(".trade-panel a.tx-link");
      try {
        await receipt.waitFor({ timeout: 45_000 });
        break;
      } catch {
        const failure = await page.locator(".trade-panel .form-error").innerText().catch(() => "");
        report.steps.attempts = (report.steps.attempts ?? 0) + 1;
        report.steps.lastFailure = failure;
        if (!/busy|rate limit|could not be funded/i.test(failure)) break;
        await page.waitForTimeout(15_000);
      }
    }
    const link = page.locator(".trade-panel a.tx-link");
    await link.waitFor({ timeout: 60_000 });
    const href = await link.getAttribute("href");
    const signature = (href || "").split("/").pop();
    report.steps.signature = signature;
    report.steps.solscanUrl = href;
    report.steps.toast = await page.locator(".toast").innerText().catch(() => "");
    report.steps.tradePanelError = await page.locator(".trade-panel .form-error").innerText().catch(() => "");
    await page.screenshot({ path: path.join(ARTIFACTS, "trade-path-after.png"), fullPage: false, timeout: 120_000 });
    report.steps.noPageErrors = pageErrors.length === 0;
    report.pageErrors = pageErrors;
  } catch (error) {
    report.steps.failure = error.message;
    report.steps.tradePanelError = await page.locator(".trade-panel .form-error").innerText().catch(() => "none");
  } finally {
    fs.writeFileSync(path.join(ARTIFACTS, "trade-path-live.json"), JSON.stringify(report, null, 2));
    await context.close();
    await browser.close();
  }

  console.log(JSON.stringify(report, null, 2));
})().catch((error) => {
  console.error(`TRADE PATH PROOF FAILED: ${error.message}`);
  process.exit(1);
});
