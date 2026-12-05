const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const ART = path.join(ROOT, "artifacts");
const cardsDir = path.join(ART, "video-v2-cards");
const segmentsDir = path.join(ART, "video-v2-segments");
fs.mkdirSync(cardsDir, { recursive: true });
fs.mkdirSync(segmentsDir, { recursive: true });
const traction = JSON.parse(fs.readFileSync(path.join(ART, "traction.json"), "utf8"));
const external = JSON.parse(fs.readFileSync(path.join(ART, "external-demo.json"), "utf8"));
const resolution = JSON.parse(fs.readFileSync(path.join(ART, "resolution-demo-final.json"), "utf8"));
const mainReport = JSON.parse(fs.readFileSync(path.join(ART, "video-v2-main-report.json"), "utf8"));
const resolutionReport = JSON.parse(fs.readFileSync(path.join(ART, "video-v2-resolution-report.json"), "utf8"));
const run = (command, args) => execFileSync(command, args, { cwd: ROOT, stdio: "inherit" });
const esc = (value) => value.replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");

function cardHtml({ kicker, title, body, detail = "", code = "", footer = "" }) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;width:1280px;height:720px;background:#0d1812;color:#f7f5ed;font-family:Arial,Helvetica,sans-serif;overflow:hidden}
    .wrap{height:100%;padding:74px 86px;display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(circle at 88% 14%,#244e35 0,transparent 38%),linear-gradient(135deg,#0d1812,#111e17)}
    .kicker{font:600 18px Arial;letter-spacing:3px;color:#d9fa63;text-transform:uppercase}.title{font:700 68px/1.02 Arial;letter-spacing:-3px;margin:22px 0 26px;max-width:1080px}.body{font:400 31px/1.35 Arial;color:#d8ded8;max-width:980px}.detail{font:400 23px/1.4 Arial;color:#aeb9b0;margin-top:24px;max-width:1000px}.code{font:600 21px monospace;color:#d9fa63;background:#ffffff0d;border:1px solid #ffffff1f;border-radius:8px;padding:15px 20px;margin-top:24px;max-width:1080px}.footer{font:500 18px Arial;color:#94a299;border-top:1px solid #ffffff22;padding-top:20px}.stats{display:flex;gap:20px;margin-top:28px}.stat{border:1px solid #ffffff24;border-radius:10px;padding:16px 20px;min-width:210px}.stat b{font:700 31px Arial;color:#d9fa63;display:block}.stat span{font:500 17px Arial;color:#aeb9b0}
  </style></head><body><div class="wrap"><div><div class="kicker">${esc(kicker)}</div><h1 class="title">${title}</h1><div class="body">${body}</div>${detail ? `<div class="detail">${detail}</div>` : ""}${code ? `<div class="code">${esc(code)}</div>` : ""}</div><div class="footer">${esc(footer)}</div></div></body></html>`;
}

const cards = [
  {
    file: "01-title.png", duration: 6,
    html: cardHtml({ kicker: "Solana Perps & Prediction Markets Hackathon", title: "DEADLINE<br/><span style='color:#d9fa63'>Will it ship?</span>", body: "Prediction markets for public bounties and cross-team GitHub deadlines.", detail: "A real product, real PREDICT pm-AMM trades, and GitHub event evidence on Solana devnet.", footer: "xshadowxiq.github.io/deadline-markets/ · Solana devnet only · test funds have no value" }),
  },
  {
    file: "02-problem.png", duration: 6,
    html: cardHtml({ kicker: "The problem", title: "A deadline is public.<br/>The forecast usually isn't.", body: "Bounty funders and downstream teams need a market for whether promised work lands on time.", detail: "Deadline turns a public GitHub issue into YES/NO with an on-chain deadline and a public GitHub receipt.", footer: "No private forecast database · every market carries its own resolution rule" }),
  },
  {
    file: "03-solana.png", duration: 6,
    html: cardHtml({ kicker: "Why Solana?", title: "Public state. Instant liquidity.<br/>No private registry.", body: "<div class='stats'><div class='stat'><b>Public</b><span>market + settlement state</span></div><div class='stat'><b>Instant</b><span>PREDICT pm-AMM liquidity</span></div><div class='stat'><b>Low fees</b><span>small markets work</span></div></div>", code: "deadline:owner/repo#issue", footer: "PREDICT's deployed program owns the AMM, tokens, collateral, and settlement." }),
  },
  {
    file: "03b-pmamm.png", duration: 8,
    html: cardHtml({ kicker: "Why the pm-AMM — not a side feature", title: "Outcome tokens need an AMM<br/>built for outcome tokens.", body: "<div class='stats'><div class='stat'><b>Uniform</b><span>loss-vs-rebalancing</span></div><div class='stat'><b>Lₜ = L₀√(T−t)</b><span>time-decaying liquidity</span></div><div class='stat'><b>1:1</b><span>winning token = 1 USDC</span></div></div>", detail: "vs. order books, constant-product curves, LMSR and parimutuel: the pm-AMM fills both sides instantly from pooled liquidity, keeps LP loss uniform across prices, pays LPs continuously via dC_t, and checks vault solvency on every swap.", code: "PREDICT · createMarket → quote → swap → provide liquidity → resolve → claim — 34 instructions, 266 tests", footer: "Caveat stated up front: the paper notes the model is less suited to one-off surprises. We use it for liquidity + LVR on binary markets with deterministic resolution." }),
  },
  {
    file: "04-external.png", duration: 7,
    html: cardHtml({ kicker: "Real external market", title: "sparkfun-labs/pm-amm#12", body: "Opened by <b>Degenapetrader</b> — not by Deadline.", detail: "Market #202847948557821 · seven-day devnet market · live on the public board", code: "xshadowxiq.github.io/deadline-markets/#/market/202847948557821", footer: "This is the primary judge path; the board is no longer 100% self-referential." }),
  },
  {
    file: "07-proof.png", duration: 6,
    html: cardHtml({ kicker: "On-chain proof", title: "Create → trade → provide liquidity → resolve", body: "<div>Market creation: <b>5KMV9nH…if8</b></div><div style='margin-top:14px'>Liquidity deposit: <b>3wKvfnqn…d2</b></div><div style='margin-top:14px'>GitHub evidence resolution: <b>44rqNdQ8…Seu</b></div>", detail: "Every transaction opens on Solscan with the devnet cluster selected. The video shows the live Solscan links inside the product.", code: "github.com/xShadowxIQ/deadline-markets → artifacts/external-demo.json · artifacts/lp-proof.json", footer: "Real devnet signatures, not mocks." }),
  },
  {
    file: "08-caveat.png", duration: 7,
    html: cardHtml({ kicker: "The incentive caveat — stated up front", title: "We don't pretend self-prediction is clean.", body: "We scope V1 to cross-team and public-bounty issues because betting on your own deadline is a weak incentive.", detail: "Maintainers still control issue state. Resolution is creator-submitted, not dispute-protected yet. The controlled video segment uses a self-owned issue only to prove mechanics — not external adoption.", footer: "Saying the weakness first is better than letting a judge discover it." }),
  },
  {
    file: "09-cta.png", duration: 8,
    html: cardHtml({ kicker: "Try it · trade it", title: "Make a stranger's forecast useful.", body: "<div>Live app: <b>xshadowxiq.github.io/deadline-markets/</b></div><div style='margin-top:14px'>External market: <b>…/#/market/202847948557821</b></div>", detail: `<div class='stats'><div class='stat'><b>${traction.uniqueThirdPartyWallets}</b><span>third-party wallets</span></div><div class='stat'><b>${traction.thirdPartySwapCount}</b><span>third-party swaps</span></div><div class='stat'><b>${traction.projectWalletSwapCount}</b><span>project trades excluded</span></div></div><div style='margin-top:18px;font-size:22px'>Project wallet (excluded): ${traction.pmAmmMetrics?.projectVolumeUsdc ?? 0} mUSDC pm-AMM volume · ${traction.pmAmmMetrics?.projectSwapFeesUsdc ?? 0} mUSDC swap fees</div>`, code: "Counts come from successful on-chain swap instructions — not impressions, likes, or creator trades.", footer: "Devnet only · test funds have no value · full counts: artifacts/traction.json" }),
  },
];

function ass(events) {
  const header = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,DejaVu Sans,25,&H00FFFFFF,&H00FFFFFF,&H00000000,&H88000000,-1,0,0,0,100,100,0,0,3,1,0,2,42,42,34,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  return header + events.map(([start, end, text]) => `Dialogue: 0,${start},${end},Default,,0,0,0,,${text}`).join("\n");
}

(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    for (const card of cards) {
      await page.setContent(card.html, { waitUntil: "load" });
      await page.screenshot({ path: path.join(cardsDir, card.file) });
    }
  } finally {
    await browser.close();
  }

  const cardSegments = new Map();
  for (const card of cards) {
    const output = path.join(segmentsDir, card.file.replace(".png", ".mp4"));
    run("ffmpeg", ["-y", "-loop", "1", "-i", path.join("artifacts/video-v2-cards", card.file), "-t", String(card.duration), "-r", "30", "-vf", "format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-an", output]);
    cardSegments.set(path.basename(output), output);
  }

  const mainAss = path.join(ART, "video-v2-main.ass");
  fs.writeFileSync(mainAss, ass([
    ["0:00:00.00", "0:00:05.50", "External market · sparkfun-labs/pm-amm#12"],
    ["0:00:05.50", "0:00:12.00", "Trade YES / NO through PREDICT's time-aware pm-AMM"],
    ["0:00:12.00", "0:00:18.00", "Create from any public GitHub issue"],
    ["0:00:18.00", "0:00:23.80", "Confirmed Solscan transaction link inside the app"],
  ]));
  const mainOut = path.join(segmentsDir, "10-main.mp4");
  run("ffmpeg", ["-y", "-i", path.join(ART, "video-v2-main.webm"), "-vf", `ass=${mainAss},fps=30,format=yuv420p`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-an", mainOut]);

  const resolutionAss = path.join(ART, "video-v2-resolution.ass");
  fs.writeFileSync(resolutionAss, ass([
    ["0:00:00.00", "0:00:05.50", "Controlled self-owned demo · mechanics only"],
    ["0:00:05.50", "0:00:10.56", "GitHub evidence → YES → on-chain resolution"],
  ]));
  const resolutionOut = path.join(segmentsDir, "11-resolution.mp4");
  run("ffmpeg", ["-y", "-i", path.join(ART, "video-v2-resolution.webm"), "-vf", `ass=${resolutionAss},fps=30,format=yuv420p`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-an", resolutionOut]);

  const segmentFiles = [
    cardSegments.get("01-title.mp4"),
    cardSegments.get("02-problem.mp4"),
    cardSegments.get("03-solana.mp4"),
    cardSegments.get("03b-pmamm.mp4"),
    cardSegments.get("04-external.mp4"),
    mainOut,
    resolutionOut,
    cardSegments.get("07-proof.mp4"),
    cardSegments.get("08-caveat.mp4"),
    cardSegments.get("09-cta.mp4"),
  ].filter(Boolean);

  const listFile = path.join(segmentsDir, "concat.txt");
  fs.writeFileSync(listFile, segmentFiles.map((file) => `file '${file}'`).join("\n"));
  const output = path.join(ART, "deadline-demo-v2.mp4");
  run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", path.relative(ROOT, listFile), "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output]);

  const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", output], { encoding: "utf8" }).trim());
  const manifest = { generatedAt: new Date().toISOString(), output, durationSeconds: duration, segments: segmentFiles.map((file) => path.basename(file)), source: { main: mainReport, resolution: resolutionReport, external, resolution, traction } };
  fs.writeFileSync(path.join(ART, "deadline-demo-v2.json"), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ output, durationSeconds: duration, segments: manifest.segments }, null, 2));
})().catch((error) => { console.error(error); process.exit(1); });
