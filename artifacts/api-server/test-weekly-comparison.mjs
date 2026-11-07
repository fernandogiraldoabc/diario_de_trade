import { build } from "esbuild";
import { spawnSync } from "node:child_process";
await build({
  entryPoints: ["src/lib/weekly-comparison.test.ts"],
  outfile: "node_modules/.cache/weekly-comparison.test.mjs",
  bundle: true, platform: "node", format: "esm",
  external: ["sharp", "tesseract.js", "@tesseract.js-data/eng", "supertest", "@google-cloud/storage", "pino", "pino-http", "express", "cookie-parser", "cors", "bcryptjs", "openid-client", "pg-native"],
  banner: { js: 'import {createRequire as testRequire} from "node:module"; const require=testRequire(import.meta.url);' },
});
const child = spawnSync(process.execPath, ["--test", "artifacts/api-server/node_modules/.cache/weekly-comparison.test.mjs"], {
  cwd: "../..", stdio: "inherit", env: { ...process.env, NODE_ENV: "production", LOG_LEVEL: "silent" },
});
process.exitCode = child.status ?? 1;
