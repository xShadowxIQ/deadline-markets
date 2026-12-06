// Live verification of the rule simulator against the deployed site and real GitHub data.
// Two cases: an open issue with no close (expect NO) and an issue that was closed
// before the chosen deadline (expect YES).
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const APP = "https://xshadowxiq.github.io/deadline-markets/";
const ARTIFACTS = path.resolve(__dirname, "..", "artifacts");
const HOST_CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";
const CHROME = process.env.CHROME_PATH || (fs.existsSync(HOST_CHROME) ? HOST_CHROME : undefined);

async function run(browser, issueUrl, deadlineLabel) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${APP}#/simulate`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".simulator-panel");
  await page.getByLabel("Issue URL").fill(issueUrl);
  if (deadlineLabel) {
    const select = page.locator(".simulator-controls select");
    await select.selectOption(deadlineLabel);
    console.log(`[case ${issueUrl}] selected value = ${await select.inputValue()}`);
  }
  await page.getByRole("button", { name: /run simulation/i }).click();
  await page.waitForSelector(".simulator-verdict strong", { timeout: 45_000 });
  const verdict = (await page.locator(".simulator-verdict strong").innerText()).trim();
  const verdictLine = (await page.locator(".simulator-verdict > span").innerText()).trim();
  const reason = (await page.locator(".simulator-verdict p").innerText()).trim();
  const evidence = await page.locator(".simulator-evidence li").allInnerTexts();
  const state = (await page.locator(".simulator-issue-state").innerText()).trim();
  const caveat = (await page.locator(".simulator-caveat").innerText()).trim();
  const verifyLink = await page.locator(".simulator-evidence a.tx-link").getAttribute("href");
  await page.close();
  return { issueUrl, deadline: deadlineLabel || "default", verdict, verdictLine, reason, evidence, state, verifyLink, caveatPresent: caveat.includes("Nothing was submitted on-chain") };
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const results = [];
  try {
    results.push(await run(browser, "https://github.com/sparkfun-labs/pm-amm/issues/12", null));
    results.push(await run(browser, "https://github.com/xShadowxIQ/deadline-markets/issues/1", null));
    results.push(await run(browser, "https://github.com/xShadowxIQ/deadline-markets/issues/1", "30d"));
    const shot = path.join(ARTIFACTS, "simulator-live.png");
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${APP}#/simulate`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".simulator-panel");
    await page.getByLabel("Issue URL").fill("https://github.com/xShadowxIQ/deadline-markets/issues/1");
    await page.locator(".simulator-controls select").selectOption("30d");
    await page.getByRole("button", { name: /run simulation/i }).click();
    await page.waitForSelector(".simulator-verdict strong", { timeout: 45_000 });
    await page.screenshot({ path: shot, fullPage: true, timeout: 120_000 });
    await page.close();
    results.push({ screenshot: shot });
  } finally {
    await browser.close();
  }

  const open = results[0];
  const closed = results[1];
  const afterDeadline = results[2];
  const report = {
    generatedAt: new Date().toISOString(),
    target: APP + "#/simulate",
    methodology: "Live browser run against the deployed app and the real GitHub REST API: an open issue with no close, a closed issue judged at a deadline after its close, and the same closed issue judged at a deadline before its close.",
    cases: [open, closed, afterDeadline],
    checks: {
      openIssueWithoutCloseIsNo: open.verdict === "NO",
      closedIssueAfterCloseDeadlineIsYes: closed.verdict === "YES",
      closeAfterTheDeadlineIsNotCounted: afterDeadline.verdict === "NO" && afterDeadline.evidence.some((line) => /after the deadline/.test(line)),
      evidenceListed: open.evidence.length + closed.evidence.length >= 1,
      simulationCaveatShown: open.caveatPresent && closed.caveatPresent,
    },
  };
  fs.writeFileSync(path.join(ARTIFACTS, "simulator-live.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  const failed = Object.entries(report.checks).filter(([, value]) => !value);
  if (failed.length) throw new Error(`Simulator live checks failed: ${failed.map(([key]) => key).join(", ")}`);
})().catch((error) => {
  console.error(`SIMULATOR LIVE CHECK FAILED: ${error.message}`);
  process.exit(1);
});
