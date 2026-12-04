import test from "node:test";
import assert from "node:assert/strict";
import type { Request, Response } from "express";
import {
  parseFrontendOrigins,
  defaultFrontendOrigin,
} from "../src/lib/frontend-origins.ts";
import { createFrontendAccess } from "../src/middlewares/frontend-access.ts";

test("unset or empty FRONTEND_ORIGINS accepts only the published Worker, including preflight", () => {
  for (const setting of [undefined, "", "  "]) {
    assert.deepEqual(
      [...parseFrontendOrigins(setting)],
      [defaultFrontendOrigin],
    );
    for (const method of ["GET", "OPTIONS"]) {
      const headers = new Map<string, string>();
      let nextCalled = false;
      let status = 200;
      const req = {
        method,
        protocol: "https",
        get: (name: string) =>
          ({
            origin: defaultFrontendOrigin,
            host: "dealpilot-ai-lelz.onrender.com",
          })[name],
      } as Request;
      const res = {
        vary: (name: string) => headers.set("vary", name),
        setHeader: (name: string, value: string) =>
          headers.set(name.toLowerCase(), value),
        sendStatus: (value: number) => {
          status = value;
        },
      } as unknown as Response;
      createFrontendAccess(setting)(req, res, () => {
        nextCalled = true;
      });
      assert.equal(
        headers.get("access-control-allow-origin"),
        defaultFrontendOrigin,
      );
      assert.equal(status, method === "OPTIONS" ? 204 : 200);
      assert.equal(nextCalled, method !== "OPTIONS");
    }
  }
});

test("a root trailing slash is safe, explicit origins replace the default", () => {
  assert.deepEqual(
    [
      ...parseFrontendOrigins(
        ` ${defaultFrontendOrigin}/ , https://preview.example/ `,
      ),
    ],
    [defaultFrontendOrigin, "https://preview.example"],
  );
  assert.deepEqual(
    [...parseFrontendOrigins("https://another.example")],
    ["https://another.example"],
  );
  assert.ok(!parseFrontendOrigins().has("https://another.workers.dev"));
});

test("paths, credentials, query strings, wildcards, null and remote HTTP fail closed without leaking input", () => {
  for (const value of [
    "*",
    "null",
    "https://*.workers.dev",
    "http://remote.example",
    "https://user:do-not-log@example.com",
    `${defaultFrontendOrigin}/board`,
    `${defaultFrontendOrigin}?key=do-not-log`,
    `${defaultFrontendOrigin}#fragment`,
  ]) {
    assert.throws(
      () => parseFrontendOrigins(value),
      (error: Error) =>
        error.message.startsWith("FRONTEND_ORIGINS must contain") &&
        !error.message.includes(value),
    );
  }
  assert.ok(
    parseFrontendOrigins("http://localhost:3001, http://127.0.0.1:3001/").has(
      "http://127.0.0.1:3001",
    ),
  );
});
