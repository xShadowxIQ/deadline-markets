import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1400,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    // Component tests drive async wallet state; a loaded CI box can starve a worker.
    // 20s keeps the suite deterministic without masking real failures.
    testTimeout: 20_000,
    hookTimeout: 20_000,
    // Node 22 cannot import Anchor's CommonJS BN through the SDK's ESM build.
    // Use PREDICT's documented CJS artifacts in Node tests only; browsers use ESM.
    alias: {
      "@pm-amm/sdk/math": fileURLToPath(new URL("./node_modules/@pm-amm/sdk/dist/math.cjs", import.meta.url)),
      "@pm-amm/sdk": fileURLToPath(new URL("./node_modules/@pm-amm/sdk/dist/index.cjs", import.meta.url)),
    },
  },
});
