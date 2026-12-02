import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { startMockAi } from "./tests/mock-ai.mjs";

if (!process.env.DATABASE_URL)
  throw new Error(
    "Set DATABASE_URL to a disposable migrated PostgreSQL database.",
  );
const children = [];
const provider = await startMockAi();
const env = {
  ...process.env,
  NODE_ENV: "production",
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
async function ready(url, child) {
  for (let n = 0; n < 100; n++) {
    if (child.exitCode !== null)
      throw new Error("Test server exited during startup.");
    try {
      if ((await fetch(url + "/api/healthz")).ok) return;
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
  ]);
  await run("pnpm", ["test:integration"]);
  await run("pnpm", ["test:e2e"]);
} finally {
  for (const child of children)
    if (child.exitCode === null) child.kill("SIGTERM");
  provider.server.close();
}
