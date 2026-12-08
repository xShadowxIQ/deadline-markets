
const { chromium } = require("playwright-core");
const fs = require("fs");
(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  const out = { generatedAt: new Date().toISOString(), checks: {} };
  await page.goto("https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821", { waitUntil: "domcontentloaded" });
  await page.locator(".trade-panel").waitFor({ timeout: 60_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
  const readRows = async () => {
    const open = await page.locator(".impact-table[open]").count();
    if (!open) await page.locator(".impact-table summary").first().click().catch(() => undefined);
    await page.waitForTimeout(400);
    return page.evaluate(() => [...document.querySelectorAll(".impact-table tbody tr")].map((tr) => tr.textContent.replace(/\s+/g, " ").trim()).slice(0, 2));
  };
  await page.getByRole("button", { name: "Sell", exact: true }).click().catch(() => undefined);
  await page.waitForTimeout(600);
  await page.locator(".side-picker button").nth(1).click().catch(() => undefined);
  await page.waitForTimeout(1200);
  out.sellNoRows = await readRows();
  out.checks.sellNoSizeIsInTokens = out.sellNoRows.length > 0 && out.sellNoRows.every((row) => /\d NO/.test(row));
  out.checks.sellNoAvgIsNo = out.sellNoRows.length > 0 && out.sellNoRows.every((row) => /% NO/.test(row));
  const body = await page.locator("body").innerText();
  out.checks.activitySaysOurWalletsExcluded = /our wallets excluded/i.test(body);
  // Our own trades may appear in the tape, but only labelled as ours.
  const tape = await page.evaluate(() => [...document.querySelectorAll(".trade-wallet")].map((el) => el.textContent.trim()));
  out.tapeWallets = tape;
  out.checks.everyTapeRowIsLabelled = tape.every((entry) => /\(ours\)$/.test(entry) || !/9V1f|8EJd/.test(entry));
  out.pageErrors = errors;
  fs.writeFileSync("artifacts/deployed-fix-verify.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
