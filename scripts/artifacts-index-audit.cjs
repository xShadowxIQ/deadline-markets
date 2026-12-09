#!/usr/bin/env node
/**
 * Checks that the evidence index really is an index.
 *
 * Two directions:
 *  - every artifact a judge could open is named in artifacts/README.md, so
 *    nothing is quietly left out of the evidence trail;
 *  - every local file the index links to exists, so a judge never follows a
 *    link into nothing.
 *
 * Generated files that are deliberately not committed (the gitignored
 * `*-state.json`, `traction-live.json`, `vitest-report.json`) are skipped -
 * they are live readings, not evidence.
 */
const fs = require("node:fs");
const path = require("node:path");
const { execSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const artifactsDir = path.join(root, "artifacts");
const indexPath = path.join(artifactsDir, "README.md");

const index = fs.readFileSync(indexPath, "utf8");

// Files that are intentionally not committed.
let ignored = new Set();
try {
  const list = execSync("git ls-files --others --ignored --exclude-standard artifacts", {
    cwd: root,
    encoding: "utf8",
  });
  for (const line of list.split("\n")) {
    const name = path.basename(line.trim());
    if (name) ignored.add(name);
  }
} catch {
  // No git context: fall back to a name-based skip list.
  for (const name of ["traction-live.json", "vitest-report.json"]) ignored.add(name);
  for (const entry of fs.readdirSync(artifactsDir)) {
    if (entry.endsWith("-state.json")) ignored.add(entry);
  }
}

const problems = [];

// 1. Every committed artifact file is named in the index.
const files = fs
  .readdirSync(artifactsDir, { withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name)
  .filter((name) => name !== "README.md")
  .filter((name) => name !== ".gitkeep")
  .filter((name) => !ignored.has(name))
  .sort();

for (const name of files) {
  if (!index.includes(name)) {
    problems.push(`artifact not named in artifacts/README.md: ${name}`);
  }
}

// 2. Every local file the index links to exists.
const links = [...index.matchAll(/\]\(([^)#]+?)\)/g)].map((match) => match[1]);
for (const link of links) {
  if (/^https?:/i.test(link)) continue;
  const target = path.resolve(artifactsDir, link);
  if (!fs.existsSync(target)) {
    problems.push(`artifacts/README.md links to a file that does not exist: ${link}`);
  }
}

console.log(`artifacts checked: ${files.length} files, ${links.length} links`);
if (problems.length) {
  console.error(`ARTIFACTS INDEX AUDIT FAILED: ${problems.length} problem(s)`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log("ARTIFACTS INDEX OK - every artifact is named and every link resolves");
