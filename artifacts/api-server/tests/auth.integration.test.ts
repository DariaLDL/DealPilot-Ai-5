import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createTestAccount, apiUrl } from "./test-client.ts";
import { pool } from "@workspace/db";

after(async () => {
  await pool.end();
});

test("authentication rejects anonymous and tampered cookies, isolates accounts, revokes logout, enforces expiry", async () => {
  const anonymous = await fetch(`${apiUrl}/api/dealpilot/workspace`);
  assert.equal(anonymous.status, 401);
  const a = await createTestAccount(),
    b = await createTestAccount();
  assert.equal((await a.request("auth/me")).status, 200);
  const me = await (await a.request("auth/me")).json();
  assert.deepEqual(Object.keys(me).sort(), ["email", "id", "name"]);
  const profile = {
    companyName: "PRIVATE ACCOUNT A",
    industry: "Мебель и оснащение",
    homeRegion: "Москва",
    targetRegions: [],
    productsServices: "мебель",
    keywords: "мебель",
    minBudgetRub: 0,
    maxBudgetRub: 10000000,
    exclusionKeywords: "",
  };
  assert.equal(
    (await a.request("dealpilot/profile", "PUT", profile)).status,
    200,
  );
  assert.equal(
    (await (await b.request("dealpilot/workspace")).json()).profile,
    null,
  );
  const tampered = await fetch(`${apiUrl}/api/auth/me`, {
    headers: { cookie: a.cookie().replace(/.$/, "x") },
  });
  assert.equal(tampered.status, 401);
  const duplicate = await a.request("auth/register", "POST", {
    email: a.email.toUpperCase(),
    password: a.password,
  });
  assert.equal(duplicate.status, 409);
  assert.equal(
    (
      await a.request("auth/login", "POST", {
        email: a.email,
        password: "wrong-password-42",
      })
    ).status,
    401,
  );
  const cookie = a.cookie();
  assert.equal((await a.request("auth/logout", "POST")).status, 200);
  assert.equal(
    (await fetch(`${apiUrl}/api/auth/me`, { headers: { cookie } })).status,
    401,
  );
  const login = await a.request("auth/login", "POST", {
    email: ` ${a.email.toUpperCase()} `,
    password: a.password,
  });
  assert.equal(login.status, 200);
  const setCookie = login.headers.getSetCookie().join(";");
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.equal(
    (await (await a.request("dealpilot/workspace")).json()).profile.companyName,
    profile.companyName,
  );
  const { rows } = await pool.query(
    "SELECT password FROM dealpilot_accounts WHERE id=$1",
    [a.user.id],
  );
  assert.notEqual(rows[0].password, a.password);
  assert.match(rows[0].password, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  await pool.query(
    "UPDATE dealpilot_account_sessions SET expires_at=now()-interval '1 second' WHERE account_id=$1",
    [a.user.id],
  );
  assert.equal((await a.request("dealpilot/workspace")).status, 401);
  assert.equal((await b.request("dealpilot/workspace")).status, 200);
});

test("invalid input, cross-site writes, and repeated failed logins are rejected", async () => {
  const a = await createTestAccount();
  assert.equal(
    (
      await a.request("auth/register", "POST", {
        email: "invalid",
        password: "short",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await fetch(`${apiUrl}/api/auth/logout`, {
        method: "POST",
        headers: { cookie: a.cookie(), "sec-fetch-site": "cross-site" },
      })
    ).status,
    403,
  );
  let status = 0;
  for (let i = 0; i < 10; i++)
    status = (
      await a.request("auth/login", "POST", {
        email: a.email,
        password: "wrong-password-42",
      })
    ).status;
  assert.equal(status, 429);
});
