import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export const apiUrl = process.env.API_URL || "http://localhost:3000";
let nextIp = 1;
export async function createTestAccount() {
  const email = `test-${randomUUID()}@example.test`;
  const password = "Test-only-password-42";
  // Production trusts one Render proxy. Each test account simulates a separate visitor.
  const ip = `198.18.${process.pid % 255}.${nextIp++}`;
  let cookie = "";
  const request = async (path: string, method = "GET", body?: unknown) => {
    const response = await fetch(`${apiUrl}/api/${path}`, {
      method,
      headers: {
        "x-forwarded-for": ip,
        ...(cookie ? { cookie } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const issued = response.headers.getSetCookie();
    if (issued.length)
      cookie = issued.map((value) => value.split(";")[0]).join("; ");
    return response;
  };
  const response = await request("auth/register", "POST", {
    email,
    password,
    name: "Тестовый аккаунт",
  });
  assert.equal(response.status, 200, await response.clone().text());
  const user = await response.json();
  return { request, email, password, user, cookie: () => cookie, ip };
}
