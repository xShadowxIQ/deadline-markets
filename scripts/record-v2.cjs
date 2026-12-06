const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");
const bs58Module = require("bs58");
const bs58 = bs58Module.default || bs58Module;

const ROOT = path.resolve(__dirname, "..");
const APP_URL = process.env.APP_URL || "https://xshadowxiq.github.io/deadline-markets/";
const HOST_CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const CHROME = process.env.CHROME_PATH || (fs.existsSync(HOST_CHROME) ? HOST_CHROME : undefined);
const external = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/external-demo.json"), "utf8"));
const resolution = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/resolution-demo-final.json"), "utf8"));
const secret = JSON.parse(fs.readFileSync(path.join(__dirname, ".devnet-wallet.json"), "utf8"));
const encodedSecret = bs58.encode(Uint8Array.from(secret));
const mode = process.argv[2] || "main";
const rawDir = path.join(ROOT, "artifacts", `video-v2-${mode}-raw`);
const outputVideo = path.join(ROOT, "artifacts", `video-v2-${mode}.webm`);
const reportFile = path.join(ROOT, "artifacts", `video-v2-${mode}-report.json`);
fs.mkdirSync(rawDir, { recursive: true });

(async () => {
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
  page.setDefaultTimeout(90_000);
  const report = { mode, appUrl: APP_URL, pageErrors: [], checks: {} };
  page.on("pageerror", (error) => report.pageErrors.push(error.message));
  try {
    if (mode === "main") {
      await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
      await page.locator(".market-row").first().waitFor();
      await page.waitForTimeout(2500);

      await page.goto(external.appUrl, { waitUntil: "domcontentloaded" });
      await page.locator(".trade-panel").waitFor();
      await page.waitForTimeout(2500);
      report.checks.externalIssueVisible = (await page.locator("body").innerText()).includes("sparkfun-labs/pm-amm#12");

      await page.locator("button.side-no").click();
      await page.getByLabel("Trade amount").fill("1");
      await page.getByRole("button", { name: "Buy NO", exact: true }).click();
      const tradeLink = page.locator(".tx-link").filter({ hasText: "Last transaction" });
      await tradeLink.waitFor();
      report.tradeLink = await tradeLink.getAttribute("href");
      report.checks.realUiTradeConfirmed = report.tradeLink.includes("solscan.io/tx/");
      await page.waitForTimeout(3000);

      await page.locator(".create-top").click();
      await page.locator("#issue-url").fill("https://github.com/sparkfun-labs/pm-amm/issues/12");
      await page.getByRole("button", { name: "Check issue" }).click();
      await page.locator(".issue-preview").waitFor();
      report.checks.externalPreviewVisible = (await page.locator(".issue-preview").innerText()).includes("sparkfun-labs/pm-amm#12");
      await page.screenshot({ path: path.join(ROOT, "artifacts/video-external-preview.png"), fullPage: false });
      await page.waitForTimeout(2500);
      await page.getByRole("button", { name: "Close" }).click();

      await page.goto(external.appUrl, { waitUntil: "domcontentloaded" });
      await page.locator(".tx-link").filter({ hasText: "Last transaction" }).waitFor();
      report.createExplorerLink = `https://solscan.io/tx/${external.createSignature}?cluster=devnet`;
      await page.waitForTimeout(4000);

      await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
      await page.locator(".market-row").first().waitFor();
      await page.waitForTimeout(2500);
    } else if (mode === "simulator") {
      await page.goto(`${APP_URL}#/simulate`, { waitUntil: "domcontentloaded" });
      await page.locator(".simulator-panel").waitFor();
      await page.waitForTimeout(1500);
      await page.getByLabel("Issue URL").fill("https://github.com/xShadowxIQ/deadline-markets/issues/1");
      await page.locator(".simulator-controls select").selectOption("now");
      await page.waitForTimeout(700);
      await page.getByRole("button", { name: /run simulation/i }).click();
      await page.locator(".simulator-verdict strong").waitFor({ timeout: 60_000 });
      report.simulatorVerdict = (await page.locator(".simulator-verdict strong").innerText()).trim();
      report.simulatorReason = (await page.locator(".simulator-verdict p").innerText()).trim();
      report.checks.simulatorVerdictShown = report.simulatorVerdict === "YES";
      report.checks.simulatorCaveatShown = (await page.locator(".simulator-caveat").innerText()).includes("Nothing was submitted on-chain");
      await page.waitForTimeout(3500);
    } else {
      await page.goto(resolution.appUrl, { waitUntil: "domcontentloaded" });
      await page.locator(".resolution-panel").waitFor();
      await page.getByRole("button", { name: "Check GitHub evidence" }).click();
      await page.locator(".evidence-result.yes").waitFor();
      report.evidenceText = (await page.locator(".evidence-result").innerText()).replace(/\n/g, " · ");
      report.checks.githubEvidenceProposedYes = report.evidenceText.includes("YES");
      await page.waitForTimeout(3000);
      await page.getByRole("button", { name: "Resolve YES on Solana" }).click();
      const resolutionLink = page.locator(".tx-link").filter({ hasText: "Resolution transaction" });
      await resolutionLink.waitFor();
      report.resolutionLink = await resolutionLink.getAttribute("href");
      report.checks.resolutionConfirmed = report.resolutionLink.includes("solscan.io/tx/");
      resolution.resolveSignature = report.resolutionLink.split("/tx/")[1].split("?")[0];
      fs.writeFileSync(path.join(ROOT, "artifacts/resolution-demo-final.json"), JSON.stringify(resolution, null, 2));
      await page.waitForTimeout(4000);
    }
    if (report.pageErrors.length) throw new Error(`Page errors: ${report.pageErrors.join(" | ")}`);
  } finally {
    const video = page.video();
    await context.close();
    if (video) {
      const recorded = await video.path();
      fs.copyFileSync(recorded, outputVideo);
      report.video = outputVideo;
    }
    await browser.close();
  }
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch((error) => { console.error(error); process.exit(1); });
