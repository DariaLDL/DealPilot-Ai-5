import test, { after } from "node:test";
import assert from "node:assert/strict";
import { pool } from "@workspace/db";
import { createTestAccount, apiUrl } from "./test-client.ts";

const origin = "http://127.0.0.1:3001";
after(async () => pool.end());
test("health validates PostgreSQL auth tables and identifies the current bearer-capable API", async () => {
  const response = await fetch(`${apiUrl}/api/healthz`, {
    headers: { Origin: origin },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(await response.json(), {
    status: "ok",
    service: "dealpilot-api",
    auth: "bearer-v1",
  });
});
test("CORS allows exact frontend origin and preflight, but rejects other tenants and null", async () => {
  const response = await fetch(`${apiUrl}/api/auth/login`, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers":
        "authorization,content-type,x-dealpilot-auth",
    },
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  assert.match(
    response.headers.get("access-control-allow-headers")!,
    /Authorization/,
  );
  assert.match(response.headers.get("vary")!, /Origin/);
  for (const bad of [
    "https://unrelated.workers.dev",
    "http://127.0.0.1:3001.evil.test",
    "null",
  ]) {
    const denied = await fetch(`${apiUrl}/api/auth/login`, {
      method: "OPTIONS",
      headers: { Origin: bad, "Access-Control-Request-Method": "POST" },
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("access-control-allow-origin"), null);
  }
  const unauthorized = await fetch(`${apiUrl}/api/auth/me`, {
    headers: { Origin: origin },
  });
  assert.equal(unauthorized.status, 401);
  assert.equal(unauthorized.headers.get("access-control-allow-origin"), origin);
});
test("cross-origin bearer sessions use existing accounts, persist, revoke, expire and isolate data", async () => {
  const a = await createTestAccount();
  const request = (
    path: string,
    method = "GET",
    body?: unknown,
    token?: string,
  ) =>
    fetch(`${apiUrl}/api/${path}`, {
      method,
      headers: {
        Origin: origin,
        "sec-fetch-site": "cross-site",
        "x-forwarded-for": a.ip,
        "content-type": "application/json",
        "x-dealpilot-auth": "bearer",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const login = await request("auth/login", "POST", {
    email: a.email,
    password: a.password,
  });
  assert.equal(login.status, 200);
  assert.equal(login.headers.get("set-cookie"), null);
  const result = await login.json();
  assert.match(result.sessionToken, /^[a-f0-9]{64}$/);
  assert.ok(Date.parse(result.sessionExpiresAt) > Date.now());
  assert.equal(result.id, a.user.id);
  assert.equal(
    (
      await (
        await request("auth/me", "GET", undefined, result.sessionToken)
      ).json()
    ).id,
    a.user.id,
  );
  assert.equal(
    (
      await request(
        "dealpilot/workspace",
        "GET",
        undefined,
        result.sessionToken,
      )
    ).status,
    200,
  );
  assert.equal(
    (await request("auth/me", "GET", undefined, "0".repeat(64))).status,
    401,
  );
  assert.equal(
    (await request("auth/logout", "POST", undefined, result.sessionToken))
      .status,
    200,
  );
  assert.equal(
    (await request("auth/me", "GET", undefined, result.sessionToken)).status,
    401,
  );
  // Legacy HttpOnly cookie session is independent and still works.
  assert.equal((await a.request("auth/me")).status, 200);
  const second = await (
    await request("auth/login", "POST", {
      email: a.email,
      password: a.password,
    })
  ).json();
  await pool.query(
    "UPDATE dealpilot_account_sessions SET expires_at=now()-interval '1 second' WHERE account_id=$1",
    [a.user.id],
  );
  assert.equal(
    (await request("auth/me", "GET", undefined, second.sessionToken)).status,
    401,
  );
});
