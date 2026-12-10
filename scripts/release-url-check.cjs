// Checks that every release download path quoted in the judge-facing docs
// names an asset that really exists in that release.
//
// A markdown link is covered by the link checker, but a path quoted in code
// spans - "the video URL you submitted was
// `.../releases/download/v1.5.0/deadline-demo-v4.mp4`" - is invisible to it.
// That is how a file that was never published ended up in the paste-ready
// update. This script resolves those references against the GitHub releases
// API, so a judge is never sent to an asset that is not there.
//
// The releases API is rate limited per IP for unauthenticated callers, and CI
// runners share an IP, so this uses the token when one is available and falls
// back to probing the download URL directly - which is the thing a judge
// actually hits - when the API cannot answer.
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

const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";

async function readRelease(tag) {
  const headers = {
    "user-agent": "deadline-release-asset-check",
    accept: "application/vnd.github+json",
  };
  if (TOKEN) headers.authorization = `Bearer ${TOKEN}`;
  try {
    const response = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${tag}`, {
      headers,
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) {
      return { error: `the releases API answered HTTP ${response.status}${response.status === 403 ? " (rate limited)" : ""}` };
    }
    const release = await response.json();
    return { names: (release.assets || []).map((a) => a.name) };
  } catch (error) {
    // A network error is not a verdict about the asset. The caller falls back
    // to probing the download URL.
    return { error: `the releases API could not be reached (${error.message})` };
  }
}

// The fallback: ask the download URL itself. A judge clicking the link gets
// exactly this answer, so it is the ground truth that matters.
async function assetDownloads(tag, asset) {
  try {
    const response = await fetch(`https://github.com/${REPO}/releases/download/${tag}/${asset}`, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(30000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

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
  const undecidable = [];

  for (const [key, docs] of references) {
    const [tag, asset] = key.split("/");
    if (!cache.has(tag)) cache.set(tag, await readRelease(tag));
    const release = cache.get(tag);

    if (release.names) {
      if (!release.names.includes(asset)) {
        failures.push({ key, docs: [...docs], reason: `the release has: ${release.names.join(", ") || "no assets"}` });
      }
      continue;
    }

    // The API could not answer. Ask the download URL instead.
    const downloads = await assetDownloads(tag, asset);
    if (downloads) continue;
    undecidable.push({ key, docs: [...docs], reason: `${release.error} and the download URL did not answer 200` });
  }

  if (failures.length || undecidable.length) {
    if (failures.length) {
      console.error("RELEASE ASSETS MISSING:");
      for (const failure of failures) {
        console.error(`  ${failure.key} - ${failure.reason} (quoted in ${failure.docs.join(", ")})`);
      }
    }
    if (undecidable.length) {
      console.error("RELEASE ASSETS COULD NOT BE CHECKED:");
      for (const item of undecidable) {
        console.error(`  ${item.key} - ${item.reason} (quoted in ${item.docs.join(", ")})`);
      }
    }
    process.exit(1);
  }
  console.log(`RELEASE ASSETS OK - ${references.size} quoted download path(s) exist`);
}

main().catch((error) => {
  console.error("RELEASE ASSET CHECK FAILED: " + error.message);
  process.exit(1);
});
