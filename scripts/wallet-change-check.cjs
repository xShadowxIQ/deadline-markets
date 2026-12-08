
const { chromium } = require("playwright-core");
const fs = require("fs");
(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => {
    const address = "6uBSAd3EGoRmFF1FjR1hG1tagXcAPYPT57sXM5SHh8pf";
    const handlers = [];
    window.phantom = {
      solana: {
        isPhantom: true,
        publicKey: { toString: () => address },
        connect: async () => ({ publicKey: { toString: () => address } }),
        signTransaction: async (tx) => tx,
        signAllTransactions: async (txs) => txs,
        on: (event, handler) => { if (event === "accountChanged") handlers.push(handler); },
      },
    };
    window.__fireAccountChanged = () => handlers.forEach((h) => h());
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 100)));
  await page.goto("https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6500);
  await page.locator("button.wallet-connect").first().click();
  await page.waitForTimeout(2500);
  const connected = await page.evaluate(() => ({
    button: document.querySelector("button.wallet-connect")?.textContent,
    pill: document.querySelector(".wallet-pill span")?.textContent,
  }));
  await page.evaluate(() => window.__fireAccountChanged());
  await page.waitForTimeout(2500);
  const changed = await page.evaluate(() => ({
    button: document.querySelector("button.wallet-connect")?.textContent,
    banner: document.querySelector(".funding-banner")?.textContent?.replace(/\s+/g, " ").slice(0, 170),
    tradeDisabled: document.querySelector(".trade-panel .button-primary")?.disabled ?? null,
  }));
  const out = {
    generatedAt: new Date().toISOString(),
    scenario: "The visitor connects a browser wallet, then switches account inside the wallet.",
    connected,
    changed,
    checks: {
      tradingIsBlocked: changed.tradeDisabled === true,
      weDoNotSwitchToTheBurner: /we will not switch you to a different wallet/i.test(changed.banner || ""),
      reconnectIsOffered: (changed.button || "").includes("Connect wallet"),
    },
    pageErrors: errors,
  };
  fs.writeFileSync("/root/hackathons/perps-prediction-2026/deadline/artifacts/wallet-change-check.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
