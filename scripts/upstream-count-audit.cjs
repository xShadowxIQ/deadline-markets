
/**
 * Audit the numbers we quote from the upstream program against the upstream
 * source itself, so our README cannot drift out of sync with it.
 *
 * Two definitions are checked because upstream uses both:
 *   - "266 tests": the upstream repo's own stated total (Rust unit + TS
 *     integration + Python property tests), read from their README;
 *   - the Rust program tests we can count ourselves in the cloned source.
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const REF = "/root/hackathons/perps-prediction-2026/pm-amm-reference";
const ROOT = path.resolve(__dirname, "..");

function countRustProgramTests() {
  const files = execFileSync("find", [`${REF}/anchor/programs/pm_amm/src`, "-name", "*.rs"], { encoding: "utf8" })
    .trim().split("\n").filter(Boolean);
  let total = 0;
  for (const file of files) {
    total += (fs.readFileSync(file, "utf8").match(/#\[test\]/g) || []).length;
  }
  return total;
}

function upstreamStatedTotals() {
  const readme = fs.readFileSync(path.join(REF, "README.md"), "utf8");
  const llms = fs.readFileSync(path.join(REF, "llms.txt"), "utf8");
  const total = /\*\*(\d+) tests total/.exec(readme)?.[1] ?? null;
  const rustRow = /Rust unit tests[^|]*\|\s*(\d+)/.exec(readme)?.[1] ?? null;
  const instructions = /(\d+) instructions \(/.exec(llms)?.[1] ?? null;
  return { total: total ? Number(total) : null, rustUnitTests: rustRow ? Number(rustRow) : null, instructions: instructions ? Number(instructions) : null };
}

const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
const claims = {
  testsTotal: /(\d+) tests across the upstream repo/.exec(readme)?.[1] ?? null,
  rustUnitTests: /, (\d+) of them Rust unit tests/.exec(readme)?.[1] ?? null,
  instructions: /That is (\d+) instructions/.exec(readme)?.[1] ?? null,
};
const upstream = upstreamStatedTotals();
const countedRustTests = countRustProgramTests();

const problems = [];
if (claims.testsTotal && Number(claims.testsTotal) !== upstream.total) problems.push(`README says ${claims.testsTotal} upstream tests; upstream README says ${upstream.total}`);
if (claims.rustUnitTests && Number(claims.rustUnitTests) !== upstream.rustUnitTests) problems.push(`README says ${claims.rustUnitTests} upstream Rust unit tests; upstream README says ${upstream.rustUnitTests}`);
if (claims.instructions && Number(claims.instructions) !== upstream.instructions) problems.push(`README says ${claims.instructions} instructions; upstream says ${upstream.instructions}`);

console.log(JSON.stringify({
  claims,
  upstream,
  countedRustTestsInProgramSource: countedRustTests,
  note: "The upstream's 266 covers the whole repo (Rust unit + TS integration + Python property tests); the Rust program source alone carries " + countedRustTests + " #[test] annotations.",
  problems,
}, null, 2));
if (problems.length) process.exitCode = 1;
else console.log("UPSTREAM COUNTS MATCH");
