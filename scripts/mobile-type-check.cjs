// Measures the type sizes and tap targets on a 390px phone, on the
// deployed build. No label should be smaller than 10px, and the trade
// controls should be at least 24px tall.

const { chromium } = require("playwright-core");
const fs = require("fs");
(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  await page.goto("https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821", { waitUntil: "domcontentloaded" });
  await page.locator(".trade-panel").waitFor({ timeout: 60_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
  const sizes = await page.evaluate(() => {
    const out = {};
    const read = (selector) => [...document.querySelectorAll(selector)].map((el) => Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10);
    out.miniTabs = read(".mini-tabs button");
    out.presets = read(".amount-presets button");
    out.sidePicker = read(".side-picker button");
    out.tractionLabels = read(".traction-primary span, .traction-excluded span");
    out.tiny = read(".trade-panel span, .trade-panel button, .traction-panel span").filter((size) => size < 10);
    out.tabsHeight = [...document.querySelectorAll(".mini-tabs button")].map((el) => Math.round(el.getBoundingClientRect().height));
    out.presetsHeight = [...document.querySelectorAll(".amount-presets button")].map((el) => Math.round(el.getBoundingClientRect().height));
    out.scrollWidth = document.documentElement.scrollWidth;
    out.innerWidth = window.innerWidth;
    return out;
  });
  fs.writeFileSync("artifacts/mobile-type-check.json", JSON.stringify(sizes, null, 2));
  console.log(JSON.stringify(sizes, null, 2));
  await browser.close();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
