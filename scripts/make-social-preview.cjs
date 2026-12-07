// Renders the repository social preview (1200x630) so shared links show the
// product instead of a blank card.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, ".github", "assets", "social-preview.png");
const traction = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts/traction.json"), "utf8"));
fs.mkdirSync(path.dirname(OUT), { recursive: true });

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#0d1812;color:#f7f5ed;font-family:Arial,Helvetica,sans-serif;overflow:hidden}
  .wrap{height:100%;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(circle at 86% 12%,#2b5e40 0,transparent 42%),linear-gradient(135deg,#0d1812,#111e17)}
  .kicker{display:flex;align-items:center;gap:12px;font:600 17px Arial;letter-spacing:3px;color:#d9fa63;text-transform:uppercase}
  .mark{width:46px;height:46px;border-radius:11px;background:#d9fa63;color:#0d1812;font:800 26px/46px Arial;text-align:center}
  h1{font:800 74px/1.03 Arial;letter-spacing:-3px;margin:22px 0 18px;max-width:960px}
  h1 em{font-style:normal;color:#d9fa63}
  p{font:400 26px/1.35 Arial;color:#cdd6cf;max-width:880px;margin:0}
  .row{display:flex;gap:18px;margin-top:28px}
  .stat{border:1px solid #ffffff26;border-radius:11px;padding:14px 20px;min-width:210px;background:#ffffff0a}
  .stat b{display:block;font:700 26px Arial;color:#d9fa63;margin-bottom:4px}
  .stat span{font:500 16px Arial;color:#aeb9b0}
  .foot{display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid #ffffff22;padding-top:20px;font:500 18px Arial;color:#94a299}
  .url{font:600 18px monospace;color:#d9fa63}
</style></head><body><div class="wrap">
  <div>
    <div class="kicker"><span class="mark">D</span>Deadline · Solana devnet</div>
    <h1>Will it <em>ship?</em><br/>Prediction markets for GitHub deadlines.</h1>
    <p>Any public GitHub issue becomes a YES/NO market on PREDICT's pm-AMM, settled by the issue's own close/reopen history.</p>
    <div class="row">
      <div class="stat"><b>2 external markets</b><span>a PREDICT issue · a Solana SIMD</span></div>
      <div class="stat"><b>proved in a browser</b><span>real create + real swap</span></div>
      <div class="stat"><b>${traction.uniqueThirdPartyWallets} third-party wallets</b><span>measured on-chain</span></div>
    </div>
  </div>
  <div class="foot"><span>Built on the pm-AMM · Solana devnet only · test funds have no value</span><span class="url">xshadowxiq.github.io/deadline-markets/</span></div>
</div></body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.setContent(html, { waitUntil: "load" });
    await page.screenshot({ path: OUT });
    console.log(`wrote ${path.relative(ROOT, OUT)} (${fs.statSync(OUT).size} bytes)`);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });