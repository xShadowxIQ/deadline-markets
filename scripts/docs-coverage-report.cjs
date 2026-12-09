
/**
 * Lists the numbers in the judge-facing docs that the docs-number audit does
 * NOT currently check. It is a coverage report, not a gate: it shows where a
 * claim could still drift unnoticed, so a human can decide which of those
 * numbers must be tied to an artifact.
 */
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const docs = ["README.md", "SUBMISSION.md", "SUBMISSION-FORM.md", "SUBMISSION-UPDATE.md", "JUDGING-SCORECARD.md", "OUTREACH.md", "DEMO.md", "artifacts/README.md"];

// The same patterns the audit uses (kept in sync by hand - if you add a
// pattern to the audit, add it here).
const checked = [
  /(\d+) unit and component tests/,
  /\((\d+) tests\)/,
  /(\d+) unit\/component tests/,
  /all (\d+) markets/,
  /(\d+) third-party wallets/,
  /(\d+) third-party swaps/,
  /(\d+) swaps, (\d+\.\d+) mUSDC/,
  /own (\d+) swaps \(/,
  /(\d+) swaps \/ (\d+\.\d+) mUSDC volume \/ (\d+\.\d+) mUSDC fees/,
  /(\d+) swaps \/ (\d+\.\d+) mUSDC \/ (\d+\.\d+) mUSDC fees/,
  /(\d+)-second (?:walkthrough|MP4)/,
  /Video length[^|]*\|\s*[^|]*\|\s*\*\*(\d+) seconds\*\*/,
  /\*\*Published cut:\*\* (\d+) seconds/,
  /(\d+)s walkthrough/,
  /checked: (\d+) links, 0 broken/,
  /(\d+) checks live/,
  /with (\d+) checks/,
  /credited \+\*?\*?(\d+\.\d+) LP shares/,
  /\+(\d+\.\d+) LP shares/,
  /Baseline \| (\d+\.\d+) LP shares/,
  /depositLiquidity\((\d+) mUSDC\)/,
];

const uncovered = [];
for (const doc of docs) {
  const full = path.join(root, doc);
  if (!fs.existsSync(full)) continue;
  const lines = fs.readFileSync(full, "utf8").split("\n");
  lines.forEach((line, index) => {
    const plain = line.replace(/\*\*/g, "");
    for (const m of plain.matchAll(/\d+(?:\.\d+)?/g)) {
      // A number inside a long token is an identifier, not a claim: market
      // ids, signatures and base58 addresses are not prose numbers.
      const before = plain.slice(Math.max(0, m.index - 40), m.index);
      const after = plain.slice(m.index + m[0].length, m.index + m[0].length + 40);
      if (/[A-Za-z0-9]{12,}$/.test(before)) continue;
      if (/^[A-Za-z0-9]{12,}/.test(after)) continue;
      if (/^v?\d+\.\d+\.\d+/.test(after)) continue;
      const start = Math.max(0, m.index - 45);
      const context = plain.slice(start, m.index + m[0].length + 45).trim();
      // Skip if ANY checked pattern matched this line (the audit sees the
      // whole line, not the individual number).
      if (checked.some((pattern) => pattern.test(plain))) continue;
      uncovered.push({ doc, line: index + 1, number: m[0], context });
    }
  });
}

// Collapse repeats of the same context.
const seen = new Set();
const unique = [];
for (const item of uncovered) {
  const key = `${item.doc}:${item.number}:${item.context}`;
  if (seen.has(key)) continue;
  seen.add(key);
  unique.push(item);
}

console.log(`numbers in the judge-facing docs that no audit pattern covers: ${unique.length}`);
for (const item of unique) {
  console.log(`${item.doc}:${item.line}  ${item.number.padStart(7)}  ${item.context}`);
}
