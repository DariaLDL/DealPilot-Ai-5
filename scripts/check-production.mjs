import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
export const frontend =
  process.env.FRONTEND_URL || "https://dealpilot.dlstudioo.workers.dev";
export const api =
  process.env.API_URL || "https://dealpilot-ai-lelz.onrender.com";
for (const value of [frontend, api]) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.origin !== value)
    throw new Error(
      "Production checks require exact public HTTPS origins, without paths or credentials.",
    );
}

// curl respects the execution environment's supplied proxy and CA trust.
async function request(url, method = "GET", headers = {}) {
  const args = [
    "--silent",
    "--show-error",
    "--max-time",
    "90",
    "--dump-header",
    "-",
    "--request",
    method,
  ];
  for (const [name, value] of Object.entries(headers))
    args.push("--header", `${name}: ${value}`);
  args.push(url);
  const { stdout } = await exec("curl", args, { maxBuffer: 8 * 1024 * 1024 });
  let rest = stdout,
    status,
    responseHeaders;
  // Skip CONNECT / 100-continue headers; use the actual origin response.
  while (rest.startsWith("HTTP/")) {
    const end = rest.indexOf("\r\n\r\n");
    if (end < 0) break;
    const lines = rest.slice(0, end).split("\r\n");
    status = Number(lines.shift().split(" ")[1]);
    responseHeaders = Object.fromEntries(
      lines
        .filter((line) => line.includes(":"))
        .map((line) => {
          const colon = line.indexOf(":");
          return [
            line.slice(0, colon).toLowerCase(),
            line.slice(colon + 1).trim(),
          ];
        }),
    );
    rest = rest.slice(end + 4);
  }
  if (!status || !responseHeaders)
    throw new Error("No HTTP response from origin.");
  let data;
  try {
    data = JSON.parse(rest);
  } catch {
    /* HTML or public config.js. */
  }
  return { status, headers: responseHeaders, body: rest, data };
}
const failures = [];
function check(condition, message) {
  console.log(`${condition ? "PASS" : "FAIL"} ${message}`);
  if (!condition) failures.push(message);
}
function report(name, r) {
  console.log(
    JSON.stringify({
      request: name,
      status: r.status,
      contentType: r.headers["content-type"],
      allowOrigin: r.headers["access-control-allow-origin"] ?? null,
      health: r.data?.status,
      code: r.data?.code,
    }),
  );
}
try {
  const [index, config, directHealth, health, preflight, me, denied] =
    await Promise.all([
      request(frontend + "/"),
      request(frontend + "/config.js"),
      request(api + "/api/healthz"),
      request(api + "/api/healthz", "GET", { Origin: frontend }),
      request(api + "/api/auth/register", "OPTIONS", {
        Origin: frontend,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers":
          "content-type,authorization,x-dealpilot-auth",
      }),
      request(api + "/api/auth/me", "GET", { Origin: frontend }),
      request(api + "/api/auth/login", "OPTIONS", {
        Origin: "https://unrelated.workers.dev",
        "Access-Control-Request-Method": "POST",
      }),
    ]);
  for (const [name, response] of Object.entries({
    index,
    config,
    directHealth,
    health,
    preflight,
    me,
    denied,
  }))
    report(name, response);
  const configured = /["']?apiBaseUrl["']?\s*:\s*["']([^"']*)["']/.exec(
    config.body,
  )?.[1];
  check(
    index.status === 200 && /<html/i.test(index.body),
    "Frontend HTML opens on Cloudflare",
  );
  check(
    config.status === 200 && configured === api,
    `config.js points to ${api}`,
  );
  check(
    (index.headers["content-security-policy"] || "").includes(api),
    "CSP permits the configured API",
  );
  check(
    directHealth.status === 200 && directHealth.data?.status === "ok",
    "API health without Origin (PostgreSQL readiness)",
  );
  check(
    directHealth.data?.auth === "bearer-v1",
    "Deployed API confirms the current auth-schema readiness check",
  );
  check(
    health.status === 200 &&
      health.data?.status === "ok" &&
      health.headers["access-control-allow-origin"] === frontend,
    "Health can be read by the published frontend",
  );
  check(
    preflight.status === 204 &&
      preflight.headers["access-control-allow-origin"] === frontend,
    "Registration preflight allows the exact Worker Origin",
  );
  const allowedHeaders = (
    preflight.headers["access-control-allow-headers"] || ""
  )
    .toLowerCase()
    .split(",")
    .map((value) => value.trim());
  check(
    ["content-type", "authorization", "x-dealpilot-auth"].every((value) =>
      allowedHeaders.includes(value),
    ),
    "Preflight permits JSON and bearer-session headers",
  );
  check(
    me.status === 401 && me.headers["access-control-allow-origin"] === frontend,
    "Anonymous /auth/me returns a readable 401",
  );
  check(
    denied.status === 403 && !denied.headers["access-control-allow-origin"],
    "Other workers.dev tenants remain denied",
  );
  if (failures.length) process.exitCode = 1;
} catch (error) {
  console.error(
    "Production HTTP checks did not complete:",
    error.stderr?.trim() || error.message,
  );
  process.exitCode = 1;
}
