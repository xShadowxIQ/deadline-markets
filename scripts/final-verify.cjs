
const { chromium } = require("playwright-core");
const fs = require("fs");
const APP = "https://xshadowxiq.github.io/deadline-markets/";
(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const out = { generatedAt: new Date().toISOString(), checks: {} };
  const errors = [];

  // 1 + 2: the traction panel and the published API.
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  await page.goto(APP, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".traction-panel", { timeout: 90_000 });
  await page.waitForTimeout(4000);
  const traction = (await page.locator(".traction-panel").innerText()).replace(/\n+/g, " · ");
  out.traction = traction.slice(0, 420);
  out.checks.tractionShowsAReadingTime = /read from chain at \d\d:\d\d UTC|last audited reading/i.test(traction);
  out.checks.excludedBucketSaysSwaps = /OUR SWAPS \(EXCLUDED\)/i.test(traction);
  out.checks.creatorFeesSaysThirdParty = /THIRD-PARTY CREATOR FEES/i.test(traction);
  out.checks.feeSaysVolumeShown = /2% of the volume shown/i.test(traction);
  const api = await (await fetch(APP + "markets.json")).json();
  const traders = (api.markets || []).map((m) => [m.id, (m.activity || {}).traders]);
  out.apiTraders = traders;
  out.checks.apiHasNoOutsideTrader = traders.every(([, value]) => value === undefined || value === 0);

  // 3 + 4: the impact table in every direction, and the phone metrics.
  await page.goto(APP + "#/market/202847948557821", { waitUntil: "domcontentloaded" });
  await page.locator(".trade-panel").waitFor({ timeout: 60_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
  const readRows = async () => {
    const open = await page.locator(".impact-table[open]").count();
    if (!open) await page.locator(".impact-table summary").first().click().catch(() => undefined);
    await page.waitForTimeout(400);
    return page.evaluate(() => [...document.querySelectorAll(".impact-table tbody tr")].map((tr) => tr.textContent.replace(/\s+/g, " ").trim()).slice(0, 2));
  };
  const directions = {};
  for (const [tab, side, expected] of [["Buy", 0, "YES"], ["Buy", 1, "NO"], ["Sell", 0, "YES"], ["Sell", 1, "NO"]]) {
    await page.getByRole("button", { name: tab, exact: true }).click().catch(() => undefined);
    await page.waitForTimeout(400);
    await page.locator(".side-picker button").nth(side).click().catch(() => undefined);
    await page.waitForTimeout(900);
    const rows = await readRows();
    directions[`${tab} ${expected}`] = rows;
    const isSell = tab === "Sell";
    out.checks[`impact_${tab}_${expected}`] = rows.length > 0
      && rows.every((row) => row.includes(`% ${expected}`))
      && rows.every((row) => (isSell ? new RegExp(`\\b${expected}\\b`).test(row) : row.includes("mUSDC")));
  }
  out.impactRows = directions;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(800);
  const phone = await page.evaluate(() => {
    const tiny = [...document.querySelectorAll(".trade-panel span, .trade-panel button")]
      .map((el) => Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10).filter((size) => size < 10);
    return {
      tiny,
      tabs: [...document.querySelectorAll(".mini-tabs button")].map((el) => Math.round(el.getBoundingClientRect().height)),
      presets: [...document.querySelectorAll(".amount-presets button")].map((el) => Math.round(el.getBoundingClientRect().height)),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  out.phone = phone;
  out.checks.phoneTypeAndTargets = phone.tiny.length === 0 && phone.tabs.every((h) => h >= 24) && phone.presets.every((h) => h >= 24) && phone.overflow <= 0;

  // 5: the wallet-change path with a fake injected provider.
  const walletPage = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  walletPage.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  await walletPage.addInitScript(() => {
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
    window.__failNextConnect = () => { failConnect = true; setTimeout(() => { failConnect = false; }, 4000); };
  });
  await walletPage.goto(APP + "#/market/202847948557821", { waitUntil: "domcontentloaded" });
  await walletPage.locator(".trade-panel").waitFor({ timeout: 60_000 }).catch(() => undefined);
  await walletPage.waitForTimeout(2500);
  await walletPage.locator("button.wallet-connect").first().click().catch(() => undefined);
  await walletPage.waitForTimeout(2500);
  const connected = await walletPage.evaluate(() => ({
    button: document.querySelector("button.wallet-connect")?.textContent,
    pill: document.querySelector(".wallet-pill")?.textContent?.replace(/\n/g, " ").trim(),
  }));
  await walletPage.evaluate(() => window.__fireAccountChanged());
  await walletPage.waitForTimeout(2500);
  const changed = await walletPage.evaluate(() => ({
    button: document.querySelector("button.wallet-connect")?.textContent,
    pill: document.querySelector(".wallet-pill")?.textContent?.replace(/\n/g, " ").trim(),
    tradeDisabled: document.querySelector(".trade-panel .button-primary")?.disabled ?? null,
    banner: document.querySelector(".funding-banner")?.textContent?.replace(/\s+/g, " ").slice(0, 120),
  }));
  // A failed reconnect must not bring the burner back.
  await walletPage.evaluate(() => window.__failNextConnect());
  await walletPage.locator("button.wallet-connect").first().click().catch(() => undefined);
  await walletPage.waitForTimeout(2500);
  const failedReconnect = await walletPage.evaluate(() => ({
    button: document.querySelector("button.wallet-connect")?.textContent,
    pill: document.querySelector(".wallet-pill")?.textContent?.replace(/\n/g, " ").trim(),
    tradeDisabled: document.querySelector(".trade-panel .button-primary")?.disabled ?? null,
  }));
  out.wallet = { connected, changed, failedReconnect };
  out.checks.walletChangeBlocksTrading = changed.tradeDisabled === true;
  out.checks.noBurnerAddressAfterChange = !/8EJd|EUjt|824E|[1-9A-HJ-NP-Za-km-z]{32,44}/.test((changed.pill || "").replace(/…/g, ""));
  out.checks.failedReconnectKeepsBlocking = failedReconnect.tradeDisabled === true;
  out.pageErrors = errors;
  fs.writeFileSync("artifacts/final-verify.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ checks: out.checks, wallet: out.wallet, apiTraders: out.apiTraders, phone: out.phone, pageErrors: errors }, null, 2));
  await browser.close();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
