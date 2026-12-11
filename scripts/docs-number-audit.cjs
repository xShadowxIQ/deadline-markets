
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const docs = [
  "README.md",
  "SUBMISSION.md",
  "SUBMISSION-FORM.md",
  "SUBMISSION-UPDATE.md",
  "JUDGING-SCORECARD.md",
  "OUTREACH.md",
  "DEMO.md",
  // The evidence index is judge-facing too: it quotes the test count, the
  // link count, the market count and the liquidity-proof numbers.
  "artifacts/README.md",
];

const traction = JSON.parse(fs.readFileSync(path.join(root, "artifacts/traction.json"), "utf8"));
const markets = JSON.parse(fs.readFileSync(path.join(root, "artifacts/markets.json"), "utf8"));
// The test count comes from vitest's JSON reporter, which is deterministic in
// every environment. The old text-scraping version silently produced -1 in CI
// (the summary was not in the last lines of the output), and an unknown count
// then reported every document as stale.
let testCount = -1;
try {
  const reportPath = path.join(root, "artifacts/vitest-report.json");
  execSync("npx vitest run --reporter=json --outputFile=" + reportPath, {
    cwd: root,
    encoding: "utf8",
    timeout: 600000,
    stdio: "ignore",
  });
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  testCount = Number(report.numTotalTests ?? report.numPassedTests ?? -1);
} catch {
  testCount = -1;
}

const videoQc = JSON.parse(fs.readFileSync(path.join(root, "artifacts/deadline-demo-v4-qc.json"), "utf8"));
const linkCheck = JSON.parse(fs.readFileSync(path.join(root, "artifacts/link-check.json"), "utf8"));
const judgePath = JSON.parse(fs.readFileSync(path.join(root, "artifacts/judge-path-report.json"), "utf8"));

const lpProof = JSON.parse(fs.readFileSync(path.join(root, "artifacts/lp-proof.json"), "utf8"));
// The sponsor-deployment state is written by a local watcher and is not
// committed, so it is absent in CI. Read it when it is there and skip that
// one claim when it is not - a missing file must never crash the audit.
const readJson = (file, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  } catch {
    return fallback;
  }
};
// The sponsor's devnet deployment state is a live reading. The local watcher
// writes it to artifacts/sponsor-deployment-state.json, but that file is not
// committed (it is a reading, not a fact), so in CI - and in any fresh clone -
// it is missing. Without a value the rules below would silently switch
// themselves off, which is the same defect as an audit that cannot check.
// So: use the local reading when it is there, and otherwise ask the sponsor's
// deployment directly with a read-only GET.
const sponsorState = readJson("artifacts/sponsor-deployment-state.json", {});
const SPONSOR_DEVNET_URL = "https://pm-amm-devnet.vercel.app/markets";

function probeSponsorDevnetStatus() {
  // This script is CommonJS and synchronous; use the blocking child process
  // API rather than making the whole audit asynchronous.
  const { execFileSync } = require("node:child_process");
  try {
    const output = execFileSync(
      "curl",
      ["-s", "-o", "/dev/null", "-w", "%{http_code}", "--max-time", "25", SPONSOR_DEVNET_URL],
      { encoding: "utf8", timeout: 40000 }
    ).trim();
    const code = Number(output);
    return Number.isFinite(code) && code > 0 ? code : null;
  } catch {
    return null;
  }
}
const rules = readJson("artifacts/rules-check.json", {});
// The hackathon page states the field size as "Submissions\n857" and
// "Registered\n2,023".
const countFrom = (text) => Number(String(text ?? "").replace(/[^0-9]/g, "")) || -1;

const truth = {
  tests: testCount,
  links: linkCheck.checked,
  judgeChecks: judgePath.steps.length,
  // The fallback-mode count is measured by a separate forced run, not remembered.
  judgeChecksFallback: readJson("artifacts/judge-path-report-fallback.json", {}).checks?.total ?? null,
  videoSeconds: videoQc.durationSeconds,
  markets: markets.count,
  thirdPartyWallets: traction.uniqueThirdPartyWallets,
  thirdPartySwaps: traction.thirdPartySwapCount,
  projectSwaps: traction.projectWalletSwapCount,
  projectVolumeUsdc: traction.pmAmmMetrics?.projectVolumeUsdc,
  projectSwapFeesUsdc: traction.pmAmmMetrics?.projectSwapFeesUsdc,
  // The date the quoted traction figures were established. The reading file is
  // regenerated every 30 minutes, so its `generatedAt` says when the file was
  // written, not when the numbers changed. `measuredSince` is the latter, and
  // it is what a doc's "as of <date>" must match.
  tractionReadingDate: (() => {
    const reading = readJson("public/traction.json", {});
    const raw = reading.measuredSince ?? reading.generatedAt;
    return typeof raw === "string" ? raw.slice(0, 10) : null;
  })(),
  // The liquidity proof is quoted in several judge-facing files (the baseline,
  // the deposit and the credited LP shares) and must track the artifact.
  lpBaselineShares: Number(lpProof.baseline.lpSharesRaw) / 1e6,
  lpDepositUsdc: lpProof.mutation.amountUsdc,
  lpSharesDelta: lpProof.read_back.diff.lpSharesDeltaHuman,
  // The sponsor's devnet deployment is down right now, and the docs say so.
  // That claim goes stale the moment it comes back, so it is checked against
  // the watcher artifact rather than left as prose.
  sponsorDevnetStatus: sponsorState.sponsorDevnetApp ?? probeSponsorDevnetStatus(),
  hackathonSubmissions: countFrom(rules.facts?.submissions),
  hackathonRegistered: countFrom(rules.facts?.registered),
};
console.log("ground truth:", JSON.stringify(truth));

const claims = [];
const unknown = [];
for (const doc of docs) {
  const lines = fs.readFileSync(path.join(root, doc), "utf8").split("\n");
  // Some tables are "| Claim | Old | New |": the Old column records the value
  // before the update, so only the New column is a claim about the present.
  let oldNewTable = false;
  lines.forEach((line, index) => {
    if (/^\|\s*Claim\s*\|\s*Old\s*\|\s*New\s*\|/.test(line)) oldNewTable = true;
    else if (!line.trimStart().startsWith("|")) oldNewTable = false;
    // Markdown emphasis must not hide a claim: `**140** unit and component
    // tests` has to match the same patterns as `140 unit and component tests`.
    let plain = line.replace(/\*\*/g, "");
    if (oldNewTable) {
      // Keep only the last cell of the row - the value being claimed now.
      const cells = plain.split("|").map((cell) => cell.trim()).filter(Boolean);
      if (cells.length >= 3) plain = cells[cells.length - 1];
    }
    const patterns = [
      [/(\d+) unit and component tests/, "tests"],
      [/\((\d+) tests\)/, "tests"],
      [/(\d+) unit\/component tests/, "tests"],
      [/all (\d+) markets/, "markets"],
      [/(\d+) third-party wallets/, "thirdPartyWallets"],
      [/(\d+) third-party swaps/, "thirdPartySwaps"],
      [/(\d+) swaps, (\d+\.\d+) mUSDC/, "projectSwaps"],
      [/own (\d+) swaps \(/, "projectSwaps"],
      [/(\d+) swaps \/ (\d+\.\d+) mUSDC volume \/ (\d+\.\d+) mUSDC fees/, ["projectSwaps", "projectVolumeUsdc", "projectSwapFeesUsdc"]],
      [/(\d+) swaps \/ (\d+\.\d+) mUSDC \/ (\d+\.\d+) mUSDC fees/, ["projectSwaps", "projectVolumeUsdc", "projectSwapFeesUsdc"]],
      [/(\d+\.\d+) mUSDC pm-AMM volume and (\d+\.\d+) mUSDC in swap fees/, ["projectVolumeUsdc", "projectSwapFeesUsdc"]],
      [/(\d+)-second (?:walkthrough|MP4)/, "videoSeconds"],
      [/Video length[^|]*\|\s*[^|]*\|\s*\*\*(\d+) seconds\*\*/, "videoSeconds"],
      [/\*\*Published cut:\*\* (\d+) seconds/, "videoSeconds"],
      [/(\d+)s walkthrough/, "videoSeconds"],
      [/checked: (\d+) links, 0 broken/, "links"],
      [/(\d+) checks live/, "judgeChecks"],
      [/with (\d+) checks/, "judgeChecks"],
      [/\((\d+) checks\)/, "judgeChecks"],
      [/live chain reads \((\d+) checks\)/, "judgeChecks"],
      // The fallback-mode count is a separate, measured number.
      [/(\d+) when the chain read has to fall back/, "judgeChecksFallback"],
      [/(\d+) checks in that mode/, "judgeChecksFallback"],
      [/credited \+\*?\*?(\d+\.\d+) LP shares/, "lpSharesDelta", 3],
      [/\+(\d+\.\d+) LP shares/, "lpSharesDelta", 3],
      [/Baseline \| (\d+\.\d+) LP shares/, "lpBaselineShares", 3],
      [/depositLiquidity\((\d+) mUSDC\)/, "lpDepositUsdc"],
      [/showed (\d+) submissions/, "hackathonSubmissions"],
      [/(\d+) submissions and/, "hackathonSubmissions"],
      [/and ([\d,]+) registered/, "hackathonRegistered"],
    ];

    // A quote number quoted in the present tense goes stale the moment the pool
    // moves. It must be presented as a dated measurement instead.
    if (/(receive|You receive)\s+[\d.]+\s*(YES|NO)/.test(plain)
      && !/recorded|records|20\d\d-\d\d-\d\d/.test(plain)) {
      claims.push({
        doc,
        line: index + 1,
        key: "liveQuote",
        claimed: "a quote number stated in the present tense",
        actual: "state the quote as a dated measurement (the pool moves)",
        text: line.trim().slice(0, 130),
      });
    }

    // "as of December 6" is a date claim. If it has fallen more than a day
    // behind the published audited reading, it is a stale observation that no
    // number check would catch.
    {
      const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const dateMatch = /as of (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})/.exec(plain);
      if (dateMatch && truth.tractionReadingDate) {
        const month = MONTHS.indexOf(dateMatch[1]);
        const claimedDate = new Date(Date.UTC(Number(dateMatch[3]), month, Number(dateMatch[2])));
        const readDate = new Date(`${truth.tractionReadingDate}T00:00:00Z`);
        const driftDays = Math.abs((readDate - claimedDate) / 86_400_000);
        if (driftDays > 1) {
          claims.push({
            doc,
            line: index + 1,
            key: "tractionReadingDate",
            claimed: dateMatch[0].replace("as of ", ""),
            actual: `the published audited reading is from ${truth.tractionReadingDate}`,
            text: line.trim().slice(0, 130),
          });
        }
      }
    }

    // While the sponsor's devnet deployment is down, a line that says the burner
    // funds itself from the faucet must also say the faucet is off - otherwise it
    // tells a judge something the app will not do.
    if (truth.sponsorDevnetStatus === 402
      && /funds itself from the (devnet )?faucet/.test(plain)
      && !/switched off|DEPLOYMENT_DISABLED|402|when the faucet was up/.test(plain)) {
      claims.push({
        doc,
        line: index + 1,
        key: "faucetStatus",
        claimed: "the burner funds itself from the faucet",
        actual: "the sponsor's devnet deployment answers 402 - the faucet is off",
        text: line.trim().slice(0, 130),
      });
    }

    // While the sponsor's devnet deployment is down, a line that presents
    // their app as working must say it is switched off. A judge who follows
    // the link and gets a 402 must not read that as our mistake.
    // The qualifier usually sits on a continuation line of the same bullet, so
    // the rule reads the whole list item the way a reader does: a line that
    // continues the item (indented, or a further line of the same block quote)
    // belongs to it.
    const isContinuation = (lineText, previousText) => {
      if (/^\s+\S/.test(lineText)) return true;
      if (/^\s*>/.test(lineText) && /^\s*>/.test(previousText)) return true;
      return false;
    };
    let itemStart = index;
    while (itemStart > 0 && isContinuation(lines[itemStart], lines[itemStart - 1])) itemStart -= 1;
    let itemEnd = index;
    while (itemEnd < lines.length - 1 && isContinuation(lines[itemEnd + 1], lines[itemEnd])) itemEnd += 1;
    const window = lines
      .slice(itemStart, itemEnd + 1)
      .join(" ")
      .replace(/\*\*/g, "");
    if (truth.sponsorDevnetStatus === 402
      && /(their|sponsor('s)?|PREDICT('s)?) (own )?devnet app/i.test(plain)
      && /\b(show up|appears|listed|visible|live|running|works)\b/i.test(plain)
      && !/switched off|DEPLOYMENT_DISABLED|402|was listed|were listed/i.test(window)) {
      claims.push({
        doc,
        line: index + 1,
        key: "sponsorDevnetStatus",
        claimed: "the sponsor's devnet app is working",
        actual: "the sponsor's devnet deployment answers 402 - it is switched off",
        text: line.trim().slice(0, 130),
      });
    }

    // "the sponsor's devnet deployment is switched off and answers 402" is only
    // true while it is actually down.
    if (truth.sponsorDevnetStatus !== null && truth.sponsorDevnetStatus !== 402 && /answers 402|DEPLOYMENT_DISABLED/.test(plain)) {
      claims.push({
        doc,
        line: index + 1,
        key: "sponsorDevnetStatus",
        claimed: "down (402)",
        actual: `the sponsor's devnet deployment answers ${truth.sponsorDevnetStatus}`,
        text: line.trim().slice(0, 130),
      });
    }
    for (const [pattern, key, decimals] of patterns) {
      const match = pattern.exec(plain);
      if (!match) continue;
      // A pattern may claim several values: the key is then a list and every
      // capture group is checked, not only the first one.
      const keys = Array.isArray(key) ? key : [key];
      keys.forEach((oneKey, index) => {
        const claimed = Number(String(match[index + 1]).replace(/,/g, ""));
        // A claim may quote a value the docs round to (e.g. "+10.197 LP shares").
        const actual = decimals === undefined ? truth[oneKey] : Number(truth[oneKey].toFixed(decimals));
        // If the ground truth is unavailable (-1 or null), the claim cannot be
        // judged. Record that instead of reporting the document as stale.
        if (actual === -1 || actual === null || Number.isNaN(actual)) {
          unknown.push({ doc, line: index + 1, key: oneKey, claimed, text: line.trim().slice(0, 130) });
          return;
        }
        if (claimed !== actual) {
          claims.push({ doc, line: index + 1, key: oneKey, claimed, actual, text: line.trim().slice(0, 130) });
        }
      });
    }
  });
}
// The paste-ready description states its own character count: verify it.
const updateDoc = fs.readFileSync(path.join(root, "SUBMISSION-UPDATE.md"), "utf8");
const descriptions = [...updateDoc.matchAll(/```\n(Deadline turns[\s\S]*?)\n```/g)].map((match) => match[1]);
descriptions.forEach((description, index) => {
  const actual = description.replace(/\n/g, "").length;
  const claimed = index === 0
    ? Number((/is (\d+) characters/.exec(updateDoc) || [])[1])
    : Number((/Tighter \((\d+) characters/.exec(updateDoc) || [])[1]);
  if (claimed !== null && claimed !== actual) {
    claims.push({ doc: "SUBMISSION-UPDATE.md", line: 0, key: `description${index}Length`, claimed, actual, text: description.slice(0, 80) });
  }
});

if (unknown.length) {
  console.error("UNDETERMINED: " + unknown.length + " claim(s) could not be checked because the ground truth was unavailable");
  for (const item of unknown) console.error("  " + item.doc + ":" + item.line + " [" + item.key + "] " + item.text);
  // An audit that cannot check a claim must not pass: a missing artifact
  // would otherwise silently switch the check off.
  console.error("UNDETERMINED CLAIMS: the audit could not decide these - fix the ground truth, do not ignore them");
  process.exit(1);
}
if (claims.length) {
  console.error(JSON.stringify(claims, null, 2));
  console.error(`STALE NUMERIC CLAIMS: ${claims.length} - fix the docs or regenerate the artifact`);
  process.exit(1);
}
console.log("NO STALE NUMERIC CLAIMS");
