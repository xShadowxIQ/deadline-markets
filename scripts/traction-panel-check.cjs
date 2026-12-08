
const { chromium } = require("playwright-core");
const fs = require("fs");
(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  await page.goto("https://xshadowxiq.github.io/deadline-markets/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".traction-panel", { timeout: 90_000 });
  await page.waitForTimeout(4000);
  const panel = (await page.locator(".traction-panel").innerText()).replace(/\n+/g, " · ");
  const published = await page.evaluate(async () => {
    const r = await fetch("./traction.json", { cache: "no-store" });
    return r.ok ? await r.json() : null;
  });
  const liveWallets = (panel.match(/THIRD-PARTY WALLETS\s*·\s*(\d+)/) || [])[1];
  const liveSwaps = (panel.match(/(\d+) swaps ·/) || [])[1];
  const out = {
    generatedAt: new Date().toISOString(),
    panel: panel.slice(0, 400),
    liveWallets: liveWallets === undefined ? null : Number(liveWallets),
    liveSwaps: liveSwaps === undefined ? null : Number(liveSwaps),
    published: published && {
      wallets: published.uniqueThirdPartyWallets,
      swaps: published.thirdPartySwapCount,
      projectSwaps: published.projectWalletSwapCount,
      excluded: published.excludedWallets.length,
    },
    checks: {
      liveMatchesPublished: published && Number(liveWallets) === published.uniqueThirdPartyWallets && Number(liveSwaps) === published.thirdPartySwapCount,
      excludedBucketIsOurs: /OUR WALLETS \(EXCLUDED\)/i.test(panel),
      ruleIsStated: /wallet we created ourselves/i.test(panel),
    },
    pageErrors: errors,
  };
  fs.writeFileSync("artifacts/traction-panel-check.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
