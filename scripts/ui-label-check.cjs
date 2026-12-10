// Checks that every button or link label the judge-facing docs quote really
// exists in the application source.
//
// The docs describe what a judge will see and click. A label that no longer
// exists is a broken instruction: the judge looks for a button that is not
// there. This check reads the docs, pulls out every "**Label** button" and
// "**Label** link", and looks each label up in src/.
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const DOCS = [
  "README.md",
  "SUBMISSION.md",
  "SUBMISSION-FORM.md",
  "SUBMISSION-UPDATE.md",
  "JUDGING-SCORECARD.md",
  "OUTREACH.md",
  "artifacts/README.md",
];
const SRC = path.join(root, "src");

function readSource() {
  const parts = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(tsx?|jsx?)$/.test(entry.name)) parts.push(fs.readFileSync(full, "utf8"));
    }
  };
  walk(SRC);
  return parts.join("\n");
}

const source = readSource();
const labels = new Map();

for (const doc of DOCS) {
  const text = fs.readFileSync(path.join(root, doc), "utf8");
  // Only an emphasised label counts: `**Buy YES** button`. Plain prose that
  // happens to end in "button" is not a UI label.
  for (const match of text.matchAll(/\*\*([^*]{2,40}?)\*\*\s+(?:button|link|strip)\b/g)) {
    const label = match[1].trim().replace(/[.,;:]+$/, "");
    if (!label || label.length < 3) continue;
    if (!labels.has(label)) labels.set(label, new Set());
    labels.get(label).add(doc);
  }
}

const missing = [];
for (const [label, docs] of labels) {
  if (!source.includes(label)) missing.push({ label, docs: [...docs] });
}

if (missing.length) {
  console.error(`UI LABELS MISSING: ${missing.length} label(s) quoted in the docs do not exist in src/`);
  for (const item of missing) {
    console.error(`  "${item.label}" (quoted in ${item.docs.join(", ")})`);
  }
  process.exit(1);
}
console.log(`UI LABELS OK - ${labels.size} quoted label(s) exist in the application source`);
