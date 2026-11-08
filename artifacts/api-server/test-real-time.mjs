import { build } from "esbuild";
import { spawnSync } from "node:child_process";
await build({
  entryPoints: ["src/lib/real-time.test.ts"],
  outfile: "node_modules/.cache/real-time.test.mjs",
  bundle: true, platform: "node", format: "esm",
  external: ["sharp", "tesseract.js", "@tesseract.js-data/eng", "supertest", "@google-cloud/storage", "pino", "pino-http", "express", "cookie-parser", "cors", "bcryptjs", "openid-client", "pg-native"],
  banner: { js: 'import {createRequire as rtTestRequire} from "node:module"; const require=rtTestRequire(import.meta.url);' },
});
const child = spawnSync(process.execPath, ["--test", "artifacts/api-server/node_modules/.cache/real-time.test.mjs"], {
  cwd: "../..", stdio: "inherit", env: { ...process.env, NODE_ENV: "production", LOG_LEVEL: "silent" },
});
process.exitCode = child.status ?? 1;
