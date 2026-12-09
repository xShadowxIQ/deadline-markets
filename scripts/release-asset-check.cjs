#!/usr/bin/env node
/**
 * Checks that the published release assets still tell the same story as the
 * repository.
 *
 * A judge who downloads an artifact from the release and compares it with the
 * repo sees two stories if they differ. The assets fall into two classes and
 * are checked differently:
 *
 *  - SNAPSHOT assets (the video, its QC, the final verification files) must be
 *    byte-identical to the repository. They are fixed once published.
 *  - LIVE artifacts (the link check, the judge-path report, the markets index,
 *    the upstream audit) are regenerated as the app and the upstream move, so
 *    byte equality is not the right test. What matters is that they do not
 *    contradict the release: a published artifact must not point at a
 *    superseded demo video.
 *
 *   node scripts/release-asset-check.cjs [tag]
 *
 * It exits non-zero on a mismatch, so it can be run before and after a
 * release. This is a publish-time check, not a permanent CI gate - the repo
 * moves on after every release by design.
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const REPO = "xShadowxIQ/deadline-markets";
const tag = process.argv[2] || "v2.4.0";

const SNAPSHOT = [
  "deadline-demo-v4.mp4",
  "deadline-demo-v4-qc.json",
  "final-verify.json",
  "final-verify-wallet.json",
];

const LIVE = ["link-check.json", "judge-path-report.json", "markets.json", "upstream-links-audit.json"];

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

(async () => {
  const problems = [];
  let matched = 0;

  const download = async (name) => {
    const url = `https://github.com/${REPO}/releases/download/${tag}/${name}`;
    const response = await fetch(url, { redirect: "follow" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  };

  for (const name of SNAPSHOT) {
    let published;
    try {
      published = await download(name);
    } catch (error) {
      problems.push(`${name}: not published in ${tag} (${error.message})`);
      continue;
    }
    const local = path.join(root, "artifacts", name);
    if (!fs.existsSync(local)) {
      problems.push(`${name}: published, but artifacts/${name} does not exist in the repo`);
      continue;
    }
    if (sha256(published) === sha256(fs.readFileSync(local))) {
      matched += 1;
      console.log(`same     ${name}`);
    } else {
      problems.push(`${name}: the published snapshot differs from the repo`);
    }
  }

  for (const name of LIVE) {
    let published;
    try {
      published = await download(name);
    } catch (error) {
      problems.push(`${name}: not published in ${tag} (${error.message})`);
      continue;
    }
    const text = published.toString("utf8");
    // A published artifact must not point at a superseded demo video: there is
    // exactly one current cut, and it is the one in this release.
    const staleVideo = [...text.matchAll(/releases\/download\/([^/]+)\/deadline-demo-v[0-9]+\.mp4/g)]
      .map((match) => match[1])
      .filter((other) => other !== tag);
    if (staleVideo.length) {
      problems.push(`${name}: points at a superseded demo video (${[...new Set(staleVideo)].join(", ")})`);
      continue;
    }
    matched += 1;
    console.log(`present  ${name} (live artifact, no stale video link)`);
  }

  console.log(`release assets checked against ${tag}: ${matched}/${SNAPSHOT.length + LIVE.length}`);
  if (problems.length) {
    console.error(`RELEASE ASSET CHECK FAILED: ${problems.length} problem(s)`);
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error("Re-upload the current files with:");
    console.error(`  gh release upload ${tag} ${[...SNAPSHOT, ...LIVE].map((n) => `artifacts/${n}`).join(" ")} --clobber`);
    process.exit(1);
  }
  console.log("RELEASE ASSETS MATCH THE REPO");
})().catch((error) => {
  console.error(`RELEASE ASSET CHECK FAILED: ${error.message}`);
  process.exit(1);
});
