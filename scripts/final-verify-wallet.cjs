
const { chromium } = require("playwright-core");
const fs = require("fs");
const APP = "https://xshadowxiq.github.io/deadline-markets/";
(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const out = { generatedAt: new Date().toISOString(), checks: {} };
  const errors = [];
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  await page.addInitScript(() => {
    const address = "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf";
    const handlers = [];
    let failConnect = false;
    window.phantom = {
      solana: {
        isPhantom: true,
        publicKey: { toString: () => address },
        connect: async () => { if (failConnect) throw new Error("User rejected the request"); return { publicKey: { toString: () => address } }; },
        signTransaction: async (tx) => tx,
        signAllTransactions: async (txs) => txs,
        on: (event, handler) => { if (event === "accountChanged") handlers.push(handler); },
      },
    };
    window.__fireAccountChanged = () => handlers.forEach((h) => h());
    window.__failNextConnect = () => { failConnect = true; setTimeout(() => { failConnect = false; }, 5000); };
  });
  await page.goto(APP + "#/market/202847948557821", { waitUntil: "domcontentloaded" });
  // Wait for the trade form, whatever it takes (the public RPC is throttled).
  await page.locator(".trade-panel").waitFor({ timeout: 90_000 }).catch(() => undefined);
  await page.waitForTimeout(4000);
  const tradeState = async () => page.evaluate(() => {
    const buttons = [...document.querySelectorAll(".trade-panel button")];
    const trade = buttons.find((b) => /^(Buy|Sell)\s+(YES|NO)$/.test(b.textContent.trim()));
    return {
      tradeText: trade ? trade.textContent.trim() : null,
      tradeDisabled: trade ? trade.disabled : null,
      pill: document.querySelector(".wallet-pill")?.textContent?.replace(/\n/g, " ").trim() || null,
      banner: document.querySelector(".funding-banner")?.textContent?.replace(/\s+/g, " ").slice(0, 100) || null,
    };
  });
  out.beforeConnect = await tradeState();
  await page.locator("button.wallet-connect").first().click().catch(() => undefined);
  await page.waitForTimeout(3000);
  out.connected = await tradeState();
  await page.evaluate(() => window.__fireAccountChanged());
  await page.waitForTimeout(3000);
  out.afterChange = await tradeState();
  await page.evaluate(() => window.__failNextConnect());
  await page.locator("button.wallet-connect").first().click().catch(() => undefined);
  await page.waitForTimeout(3000);
  out.afterFailedReconnect = await tradeState();
  out.checks.walletChangeBlocksTrading = out.afterChange.tradeDisabled === true;
  out.checks.failedReconnectKeepsBlocking = out.afterFailedReconnect.tradeDisabled === true;
  out.checks.noBurnerShownAfterChange = !/8EJd|EUjt|824E/.test(out.afterChange.pill || "");
  out.checks.noBurnerShownAfterFailedReconnect = !/8EJd|EUjt|824E/.test(out.afterFailedReconnect.pill || "");

  // The impact table in the sell directions, with the rows printed.
  const readRows = async () => {
    const open = await page.locator(".impact-table[open]").count();
    if (!open) await page.locator(".impact-table summary").first().click().catch(() => undefined);
    await page.waitForTimeout(400);
    return page.evaluate(() => [...document.querySelectorAll(".impact-table tbody tr")].map((tr) => tr.textContent.replace(/\s+/g, " ").trim()).slice(0, 2));
  };
  const directions = {};
  for (const [tab, side, expected] of [["Sell", 0, "YES"], ["Sell", 1, "NO"]]) {
    await page.getByRole("button", { name: tab, exact: true }).click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.locator(".side-picker button").nth(side).click().catch(() => undefined);
    await page.waitForTimeout(1000);
    const rows = await readRows();
    directions[`${tab} ${expected}`] = rows;
    out.checks[`impact_${tab}_${expected}`] = rows.length > 0
      && rows.every((row) => row.includes(`% ${expected}`))
      && rows.every((row) => row.includes(`${expected}`));
  }
  out.impactRows = directions;
  out.pageErrors = errors;
  fs.writeFileSync("artifacts/final-verify-wallet.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
