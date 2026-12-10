// Checks that every release download path quoted in the judge-facing docs
// names an asset that really exists in that release.
//
// A markdown link is covered by the link checker, but a path quoted in code
// spans - "the video URL you submitted was
// `.../releases/download/v1.5.0/deadline-demo-v4.mp4`" - is invisible to it.
// That is how a file that was never published ended up in the paste-ready
// update. This script resolves those references against the GitHub releases
// API, so a judge is never sent to an asset that is not there.
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const REPO = "xShadowxIQ/deadline-markets";
const DOCS = [
  "README.md",
  "SUBMISSION.md",
  "SUBMISSION-FORM.md",
  "SUBMISSION-UPDATE.md",
  "JUDGING-SCORECARD.md",
  "OUTREACH.md",
  "DEMO.md",
  "artifacts/README.md",
];

async function main() {
  const references = new Map();
  for (const doc of DOCS) {
    const text = fs.readFileSync(path.join(root, doc), "utf8");
    // Both the full URL and the "..." shorthand used in the update table.
    const pattern = /(?:https:\/\/github\.com\/[^/\s)]+\/[^/\s)]+\/releases\/download\/|(?:\.\.\/)?releases\/download\/)([^\s)`"']+)/g;
    for (const match of text.matchAll(pattern)) {
      const [tag, asset] = match[1].split("/");
      if (!tag || !asset) continue;
      const key = `${tag}/${asset}`;
      if (!references.has(key)) references.set(key, new Set());
      references.get(key).add(doc);
    }
  }

  if (!references.size) {
    console.log("RELEASE ASSETS OK - no release download paths are quoted in the docs");
    return;
  }

  const cache = new Map();
  const failures = [];
  for (const [key, docs] of references) {
    const [tag, asset] = key.split("/");
    if (!cache.has(tag)) {
      const response = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${tag}`, {
        headers: { "user-agent": "deadline-release-asset-check", accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(25000),
      });
      cache.set(tag, response.ok ? await response.json() : null);
    }
    const release = cache.get(tag);
    if (!release) {
      failures.push({ key, docs: [...docs], reason: `the release ${tag} could not be read` });
      continue;
    }
    const names = (release.assets || []).map((a) => a.name);
    if (!names.includes(asset)) {
      failures.push({ key, docs: [...docs], reason: `the release has: ${names.join(", ") || "no assets"}` });
    }
  }

  if (failures.length) {
    console.error("RELEASE ASSETS MISSING:");
    for (const failure of failures) {
      console.error(`  ${failure.key} - ${failure.reason} (quoted in ${failure.docs.join(", ")})`);
    }
    process.exit(1);
  }
  console.log(`RELEASE ASSETS OK - ${references.size} quoted download path(s) exist`);
}

main().catch((error) => {
  console.error("RELEASE ASSET CHECK FAILED: " + error.message);
  process.exit(1);
});
