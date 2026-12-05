// Start Vite only for this bounded test, then shut it down on every exit path.
const { spawn } = require("child_process");
const path = require("path");

const root = path.resolve(__dirname, "..");
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "4173"], {
  cwd: root,
  stdio: "ignore",
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function ready() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Vite exited early with code ${server.exitCode}`);
    try {
      const response = await fetch("http://127.0.0.1:4173/");
      if (response.ok) return;
    } catch {}
    await sleep(500);
  }
  throw new Error("Vite did not become ready within 30 seconds");
}

function check() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["scripts/browser-check.cjs"], {
      cwd: root,
      env: { ...process.env, APP_URL: "http://127.0.0.1:4173/" },
      stdio: "inherit",
    });
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Browser check exited with code ${code}`)));
    child.once("error", reject);
  });
}

(async () => {
  await ready();
  await check();
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  server.kill("SIGTERM");
});
