import { spawn } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { startMockAi } from "./tests/mock-ai.mjs";

if (!process.env.DATABASE_URL)
  throw new Error(
    "Set DATABASE_URL to a disposable migrated PostgreSQL database.",
  );
await import("./package-cloudflare.mjs");
const testDirectory = await mkdtemp(
  path.join(tmpdir(), "dealpilot-cloudflare-"),
);
const children = [];
const provider = await startMockAi();
const env = {
  ...process.env,
  NODE_ENV: "production",
  FRONTEND_ORIGINS: "http://127.0.0.1:3001",
  WRANGLER_SEND_METRICS: "false",
  XDG_CONFIG_HOME: path.join(testDirectory, "config"),
  SESSION_SECRET: randomBytes(32).toString("hex"),
};
// Test credentials are synthetic and only accepted by the local fixture.
for (const name of [
  "OPENAI_API_KEY",
  "AI_INTEGRATIONS_OPENAI_API_KEY",
  "AI_INTEGRATIONS_OPENAI_BASE_URL",
])
  delete env[name];
const port = process.env.TEST_PORT || "3000";
const noAiPort = process.env.TEST_NO_AI_PORT || "3002";
function start(extraEnv) {
  const child = spawn(
    process.execPath,
    ["artifacts/api-server/dist/index.mjs"],
    {
      env: { ...env, ...extraEnv },
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
  children.push(child);
  return child;
}
async function ready(url, child, resource = "/api/healthz") {
  for (let n = 0; n < 100; n++) {
    if (child.exitCode !== null)
      throw new Error("Test server exited during startup.");
    try {
      if ((await fetch(url + resource)).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("Test server health check timed out.");
}
async function run(command, args) {
  const child = spawn(command, args, {
    stdio: "inherit",
    env: {
      ...env,
      API_URL: `http://localhost:${port}`,
      API_WITHOUT_AI_URL: `http://localhost:${noAiPort}`,
      FRONTEND_URL: "http://127.0.0.1:3001",
    },
  });
  children.push(child);
  const code = await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", resolve);
  });
  if (code !== 0)
    throw new Error(`${command} ${args.join(" ")} failed (${code}).`);
}
try {
  const assets = path.join(testDirectory, "public");
  await cp("deliverables/cloudflare-public", assets, { recursive: true });
  await writeFile(
    path.join(assets, "config.js"),
    `window.DEALPILOT_CONFIG = ${JSON.stringify({ apiBaseUrl: `http://localhost:${port}` })};`,
  );
  const headers = await readFile(path.join(assets, "_headers"), "utf8");
  await writeFile(
    path.join(assets, "_headers"),
    headers.replaceAll(
      "https://dealpilot-ai-lelz.onrender.com",
      `http://localhost:${port}`,
    ),
  );
  const config = path.join(testDirectory, "wrangler.jsonc");
  // Default static asset routing, as used by a dashboard upload; no SPA fallback or API proxy.
  await writeFile(
    config,
    JSON.stringify({
      name: "dealpilot-test",
      compatibility_date: "2026-11-01",
      assets: { directory: assets },
    }),
  );
  const worker = spawn(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "dev",
      "--local",
      "--ip",
      "127.0.0.1",
      "--port",
      "3001",
      "--config",
      config,
    ],
    { env, stdio: ["ignore", "ignore", "inherit"] },
  );
  children.push(worker);
  const api = start({
    PORT: port,
    OPENAI_API_KEY: "test-only-not-a-real-key",
    OPENAI_MODEL: "gpt-4.1-mini",
    AI_INTEGRATIONS_OPENAI_BASE_URL: provider.url,
  });
  const noAi = start({ PORT: noAiPort });
  await Promise.all([
    ready(`http://localhost:${port}`, api),
    ready(`http://localhost:${noAiPort}`, noAi),
    ready("http://127.0.0.1:3001", worker, "/config.js"),
  ]);
  await run("pnpm", ["test:integration"]);
  await run("pnpm", ["test:e2e"]);
} finally {
  for (const child of children)
    if (child.exitCode === null) child.kill("SIGTERM");
  provider.server.close();
  await rm(testDirectory, { recursive: true, force: true });
}
