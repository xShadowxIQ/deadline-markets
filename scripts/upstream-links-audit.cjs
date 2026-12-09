#!/usr/bin/env node
/**
 * Audits the upstream contribution claims in the judge-facing docs.
 *
 * The docs-number audit checks NUMBERS against the artifacts. It cannot check
 * that a claim about someone else's repository is still true - and a claim
 * like "the two open pull requests" or a link to a PR that does not exist is
 * exactly the kind of drift that reads as carelessness to a judge.
 *
 * This script asks GitHub what is actually true and checks the docs against
 * it:
 *   1. every `sparkfun-labs/pm-amm` PR/issue we cite exists and is ours;
 *   2. every open PR of ours is mentioned in the judge-facing docs;
 *   3. the count of pull requests the docs claim matches the number linked.
 *
 *   node scripts/upstream-links-audit.cjs
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const REPO = "sparkfun-labs/pm-amm";
const OWNER = "xShadowxIQ";
const DOCS = [
  "README.md",
  "SUBMISSION.md",
  "SUBMISSION-FORM.md",
  "SUBMISSION-UPDATE.md",
  "JUDGING-SCORECARD.md",
  "OUTREACH.md",
  "artifacts/README.md",
];

function gh(args) {
  // This audit exists to check our upstream claims against GitHub. If it cannot
  // reach GitHub it must fail loudly, not degrade to "nothing to check". The
  // token can come from the environment or from the gh CLI's own login, so the
  // check is whether gh can authenticate at all.
  try {
    execFileSync("gh", ["auth", "status"], { encoding: "utf8", stdio: "ignore" });
  } catch {
    console.error("UPSTREAM LINKS AUDIT FAILED: gh cannot authenticate, so the upstream claims cannot be checked.");
    console.error("Run it with GH_TOKEN set (in CI: env: GH_TOKEN: ${{ github.token }}) or with gh logged in.");
    process.exit(1);
  }
  try {
    const out = execFileSync("gh", args, { encoding: "utf8", maxBuffer: 8 << 20 });
    return out.trim() ? JSON.parse(out) : [];
  } catch (error) {
    const detail = String(error.stderr || error.message).split("\n")[0].slice(0, 200);
    console.error(`UPSTREAM LINKS AUDIT FAILED: could not read GitHub (${detail})`);
    process.exit(1);
  }
}

function main() {
  const openPrs = gh(["pr", "list", "-R", REPO, "--state", "open", "--limit", "100", "--json", "number,title,author,url"]);
  const ourOpenPrs = openPrs.filter((pr) => pr.author?.login === OWNER);
  const allPrs = gh(["pr", "list", "-R", REPO, "--state", "all", "--limit", "100", "--json", "number,title,author,state,url"]);
  const allIssues = gh(["issue", "list", "-R", REPO, "--state", "all", "--limit", "100", "--json", "number,title,author,state,url"]);

  const prByNumber = new Map(allPrs.map((pr) => [pr.number, pr]));
  const issueByNumber = new Map(allIssues.map((i) => [i.number, i]));

  // What the docs actually cite.
  const citedPrs = new Set();
  const citedIssues = new Set();
  const docText = new Map();
  for (const doc of DOCS) {
    const full = path.join(ROOT, doc);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, "utf8");
    docText.set(doc, text);
    for (const m of text.matchAll(/sparkfun-labs\/pm-amm\/pull\/(\d+)/g)) citedPrs.add(Number(m[1]));
    for (const m of text.matchAll(/sparkfun-labs\/pm-amm\/issues\/(\d+)/g)) citedIssues.add(Number(m[1]));
  }

  const problems = [];

  // 1. Every cited PR/issue must exist and be ours.
  for (const number of citedPrs) {
    const pr = prByNumber.get(number);
    if (!pr) {
      problems.push(`cited pull request #${number} does not exist on ${REPO}`);
    } else if (pr.author?.login !== OWNER) {
      problems.push(`cited pull request #${number} was opened by ${pr.author?.login}, not ${OWNER}`);
    }
  }
  for (const number of citedIssues) {
    const issue = issueByNumber.get(number);
    if (!issue) {
      problems.push(`cited issue #${number} does not exist on ${REPO}`);
      continue;
    }
    // An issue we merely commented on is a legitimate citation - we must not
    // claim we opened it. The check is that we actually contributed to it.
    if (issue.author?.login !== OWNER) {
      const comments = gh(["issue", "view", String(number), "-R", REPO, "--json", "comments"]);
      const ours = (comments.comments || []).some((c) => c.author?.login === OWNER);
      if (!ours) {
        problems.push(`cited issue #${number} was opened by ${issue.author?.login} and we never commented on it`);
      }
    }
  }

  // 2. Every open PR of ours must be mentioned in the judge-facing docs.
  for (const pr of ourOpenPrs) {
    const mentioned = [...docText.entries()].some(([, text]) =>
      text.includes(`sparkfun-labs/pm-amm/pull/${pr.number}`),
    );
    if (!mentioned) {
      problems.push(`open pull request #${pr.number} ("${pr.title}") is not mentioned in the judge-facing docs`);
    }
  }

  // 3. A doc that states how many pull requests we have open must state the
  //    right number.
  const words = ["two", "three", "four", "five"];
  for (const [doc, text] of docText) {
    // Skip lines that DESCRIBE this rule ("a doc that says 'two open pull
    // requests' must say the number that is actually open") - they are not
    // claims about our own pull requests.
    const claims = text
      .split("\n")
      .filter((line) => !/must say the/.test(line))
      .join("\n");
    const openClaim = /(two|three|four|five)\s+open\s+(pull requests?|PRs?)/gi;
    for (const m of claims.matchAll(openClaim)) {
      const claimed = words.indexOf(m[1].toLowerCase()) + 2;
      if (claimed !== ourOpenPrs.length) {
        problems.push(`${doc} says "${m[0]}" but ${ourOpenPrs.length} pull requests are open`);
      }
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    repo: REPO,
    ourOpenPrs: ourOpenPrs.map((pr) => ({ number: pr.number, title: pr.title, url: pr.url })),
    citedPrs: [...citedPrs].sort((a, b) => a - b),
    citedIssues: [...citedIssues].sort((a, b) => a - b),
    problems,
    ok: problems.length === 0,
  };
  fs.writeFileSync(path.join(ROOT, "artifacts", "upstream-links-audit.json"), JSON.stringify(report, null, 2));

  console.log(`our open PRs on ${REPO}: ${ourOpenPrs.length} (${ourOpenPrs.map((p) => "#" + p.number).join(", ") || "none"})`);
  console.log(`cited by the judge-facing docs: PRs ${[...citedPrs].sort((a, b) => a - b).join(", ") || "none"} · issues ${[...citedIssues].sort((a, b) => a - b).join(", ") || "none"}`);
  if (problems.length) {
    console.error("UPSTREAM LINKS AUDIT FAILED:");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log("UPSTREAM LINKS AUDIT OK - every claim matches GitHub");
}

main();
