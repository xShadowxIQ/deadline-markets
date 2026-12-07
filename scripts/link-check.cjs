// Checks every link in the judge-facing docs and the live site: a judge
// clicking a 404 costs more than any feature we could add.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");
const { Connection } = require("@solana/web3.js");

const ROOT = path.resolve(__dirname, "..");
const DOCS = ["README.md", "SUBMISSION.md", "SUBMISSION-FORM.md", "JUDGING-SCORECARD.md", "OUTREACH.md", "artifacts/README.md"];
const APP = "https://xshadowxiq.github.io/deadline-markets/";
const CHROME = "/root/.hermes/tools/chromium-1208/chrome-linux64/chrome";

(async () => {
  const urls = new Map();
  for (const doc of DOCS) {
    const text = fs.readFileSync(path.join(ROOT, doc), "utf8");
    for (const match of text.matchAll(/https?:\/\/[^\s)"'`<>]+/g)) {
      const url = match[0].replace(/[.,;:]+$/, "");
      if (!urls.has(url)) urls.set(url, []);
      urls.get(url).push(doc);
    }
  }

  const results = [];
  for (const [url, docs] of urls) {
    let status = 0;
    let note = "";
    try {
      const response = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(25000), headers: { "user-agent": "deadline-link-check" } });
      status = response.status;
      note = response.headers.get("content-type") ?? "";
    } catch (error) {
      note = String(error.message).slice(0, 80);
    }
    // Solscan answers scripts with a bot check (403). That is not a broken link:
    // verify the transaction itself on devnet instead.
    const explorerTx = /solscan\.io\/tx\/([1-9A-HJ-NP-Za-km-z]{80,100})/.exec(url);
    if (explorerTx && status === 403) {
      const connection = new Connection("https://api.devnet.solana.com", "confirmed");
      const transaction = await connection.getParsedTransaction(explorerTx[1], { maxSupportedTransactionVersion: 0 });
      const exists = Boolean(transaction);
      status = exists ? 200 : 404;
      note = exists ? "explorer blocks scripts; transaction verified on devnet" : "transaction not found on devnet";
    }
    results.push({ url, status, note: note.slice(0, 70), docs: [...new Set(docs)] });
    console.log(`${String(status).padEnd(4)} ${url.slice(0, 100)}${note.includes("verified") ? "  (on-chain verified)" : ""}`);
  }

  // Links that only exist in the running app.
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.goto(APP, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const appLinks = await page.evaluate(() => Array.from(document.querySelectorAll("a[href]")).map((a) => a.href).filter((href) => href.startsWith("http")));
  await browser.close();
  for (const url of [...new Set(appLinks)]) {
    if (urls.has(url)) continue;
    let status = 0;
    try {
      const response = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(25000) });
      status = response.status;
    } catch (error) {
      status = 0;
    }
    results.push({ url, status, note: "from the live app", docs: ["live app"] });
    console.log(`${String(status).padEnd(4)} ${url.slice(0, 110)} (live app)`);
  }

  const broken = results.filter((entry) => entry.status === 0 || entry.status >= 400);
  const report = { generatedAt: new Date().toISOString(), checked: results.length, broken: broken.length, results };
  fs.writeFileSync(path.join(ROOT, "artifacts", "link-check.json"), JSON.stringify(report, null, 2));
  console.log(`\nchecked ${results.length} links, ${broken.length} broken`);
  if (broken.length) {
    for (const entry of broken) console.log("BROKEN:", entry.status, entry.url, entry.docs.join(","));
    process.exit(1);
  }
})().catch((error) => {
  console.error("LINK CHECK FAILED:", error.message);
  process.exit(1);
});
