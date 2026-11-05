import { build } from "esbuild";
import { spawnSync } from "node:child_process";
// Resolve external packages from this artifact without copying dependencies.
await build({
  entryPoints: ["src/lib/price-action.test.ts"],
  outfile: "node_modules/.cache/price-action.test.mjs",
  bundle: true, platform: "node", format: "esm",
  external: ["sharp", "supertest", "@google-cloud/storage", "pino", "pino-http", "express", "cookie-parser", "cors", "bcryptjs", "openid-client", "pg-native"],
  banner: { js: 'import {createRequire} from "node:module"; const require=createRequire(import.meta.url);' },
});
const child = spawnSync(process.execPath, ["--test", "artifacts/api-server/node_modules/.cache/price-action.test.mjs"], {
  cwd: "../..", stdio: "inherit", env: { ...process.env, NODE_ENV: "production", LOG_LEVEL: "silent" },
});
process.exitCode = child.status ?? 1;
