
// Verify every link in the outreach kit resolves (it is the copy the user posts
// publicly, so a dead link is a public error).
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const text = fs.readFileSync(path.join(ROOT, "OUTREACH.md"), "utf8");
const urls = [...new Set(text.match(/https?:\/\/[^\s)>"`]+/g) || [])]
  .map((url) => url.replace(/[.,]$/, ""))
  .filter((url) => !/github\.com\/[^/]+\/[^/]+\/issues\/\d+#/.test(url));

(async () => {
  const results = [];
  for (const url of urls) {
    let status = 0;
    let note = "";
    try {
      const response = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(25000), headers: { "user-agent": "deadline-outreach-check" } });
      status = response.status;
      note = response.headers.get("content-type") ?? "";
    } catch (error) {
      note = String(error.message).slice(0, 80);
    }
    results.push({ url, status, note: note.slice(0, 60) });
    console.log(`${String(status).padEnd(4)} ${url.slice(0, 110)}`);
  }
  const broken = results.filter((entry) => entry.status === 0 || entry.status >= 400);
  fs.writeFileSync(path.join(ROOT, "artifacts", "outreach-link-check.json"), JSON.stringify({ generatedAt: new Date().toISOString(), checked: results.length, broken: broken.length, results }, null, 2));
  console.log(`\nchecked ${results.length} outreach links, ${broken.length} broken`);
  if (broken.length) process.exitCode = 1;
})();
