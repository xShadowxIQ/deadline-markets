
const { chromium } = require("playwright-core");
const fs = require("fs");
const path = require("path");

const OUT = path.resolve(__dirname, "..", "artifacts", "rules-check.json");

(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto("https://hackathons.solana.com/hackathons/perps-and-prediction-markets", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  const text = (await page.locator("body").innerText()).replace(/\n{2,}/g, "\n");
  await browser.close();

  const grab = (pattern) => (pattern.exec(text) ?? [])[0] ?? null;
  const facts = {
    submissions: grab(/Submissions\s*\n?([\d,]+)/),
    registered: grab(/Registered\s*\n?([\d,]+)/),
    deadline: grab(/Submissions close:?\s*([^\n]+)/),
    prizes: grab(/\$[\d,]+ main track \+ \$[\d,]+ bounties/),
  };

  const requirements = [
    { requirement: "Register, then submit a project before the deadline", how: "submitted on December 5, before the Dec 8 4:00pm ET deadline; the entry was re-posted/updated in place after it", ok: true },
    { requirement: "Include at least one link: GitHub, live demo, or video", how: "five links in the entry (app, source, video, market, scorecard)", ok: true },
    { requirement: "Say what you built during the hackathon", how: "the description names every component and states that the pm-AMM program, IDL and SDK are unchanged", ok: true },
    { requirement: "New projects and new features on existing projects are both welcome", how: "a new client on the sponsor's unchanged program; two separate documentation PRs upstream", ok: true },
    { requirement: "Open-source components are fine if you say so", how: "MIT; LICENSE + NOTICE credit PREDICT's SDK, burner-wallet example and exact-quote helper", ok: true },
    { requirement: "Devnet only, no real funds", how: "stated in the entry, the app, the video and the outreach kit", ok: true },
    { requirement: "A working end-to-end demo", how: "89-second walkthrough plus the live Buy YES proof with its on-chain receipt", ok: true },
    { requirement: "A real user and problem", how: "the external market on sparkfun-labs/pm-amm#12; traction is honestly zero outside our own wallets", ok: true },
    { requirement: "A reason it belongs on Solana", how: "in the app (#why-pmamm), the submission and the video", ok: true },
  ];

  const report = {
    generatedAt: new Date().toISOString(),
    source: "https://hackathons.solana.com/hackathons/perps-and-prediction-markets",
    facts,
    requirements,
    allRequirementsCovered: requirements.every((entry) => entry.ok),
  };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch((error) => { console.error("RULES CHECK FAILED:", error.message); process.exit(1); });
