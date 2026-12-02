import test from "node:test";
import assert from "node:assert/strict";
import { createTestAccount, apiUrl } from "./test-client.ts";
import {
  application,
  client,
  assistantInput,
} from "../../../tests/fixtures.ts";

test("kanban changes persist and financial records cannot cross account boundaries", async () => {
  const a = await createTestAccount(),
    b = await createTestAccount();
  const created = await a.request(
    "dealpilot/applications",
    "POST",
    application,
  );
  assert.equal(created.status, 201, await created.clone().text());
  const item = await created.json();
  assert.equal(
    (
      await a.request(`dealpilot/applications/${item.id}`, "PUT", {
        ...application,
        status: "В работе",
      })
    ).status,
    200,
  );
  const list = await (await a.request("dealpilot/applications")).json();
  assert.equal(list.applications[0].status, "В работе");
  assert.equal(
    (await b.request(`dealpilot/applications/${item.id}`, "PUT", application))
      .status,
    404,
  );
  const createdProject = await a.request("dealpilot/finance-projects", "POST", {
    name: "ТЕСТ — проект",
    clientId: null,
    applicationId: null,
    contractAmount: 100000,
    notes: "",
  });
  assert.equal(createdProject.status, 201, await createdProject.clone().text());
  const project = await createdProject.json();
  for (const [kind, amount] of [
    ["income", 60000],
    ["expense", 10000],
    ["commission", 2000],
    ["planned_income", 40000],
  ] as const) {
    const entry = await a.request(
      `dealpilot/finance-projects/${project.id}/entries`,
      "POST",
      { kind, amount, entryDate: "2026-12-02", description: "ТЕСТ" },
    );
    assert.equal(entry.status, 201, await entry.clone().text());
  }
  assert.equal(
    (
      await b.request(
        `dealpilot/finance-projects/${project.id}/entries`,
        "POST",
        { kind: "income", amount: 1, entryDate: null, description: "" },
      )
    ).status,
    404,
  );
  const data = await (await a.request("dealpilot/finances")).json();
  assert.equal(data.entries.length, 4);
  assert.equal(
    data.entries
      .filter((x: any) => x.kind === "income")
      .reduce((n: number, x: any) => n + x.amount, 0),
    60000,
  );
  const other = await (await b.request("dealpilot/finances")).json();
  assert.deepEqual(other.projects, []);
  assert.deepEqual(other.entries, []);
  assert.equal(
    (
      await a.request(
        `dealpilot/finance-projects/${project.id}/entries`,
        "POST",
        { kind: "income", amount: -1, entryDate: null, description: "" },
      )
    ).status,
    400,
  );
});

test("AI provider contract, failures and throttling; standard OpenAI configuration also enables sales", async () => {
  const a = await createTestAccount();
  assert.equal(
    (await a.request("dealpilot/assistant", "POST", { question: "" })).status,
    400,
  );
  const result = await a.request("dealpilot/assistant", "POST", assistantInput);
  assert.equal(result.status, 200, await result.clone().text());
  assert.match((await result.json()).answer, /Тестовый анализ/);
  assert.equal(
    (await a.request("dealpilot/assistant", "POST", assistantInput)).status,
    429,
  );
  for (const question of ["TEST_PROVIDER_FAILURE", "TEST_MALFORMED_REPLY"]) {
    const account = await createTestAccount();
    assert.equal(
      (
        await account.request("dealpilot/assistant", "POST", {
          ...assistantInput,
          question,
        })
      ).status,
      502,
    );
  }
  const created = await a.request("dealpilot/clients", "POST", client);
  assert.equal(created.status, 201, await created.clone().text());
  const record = await created.json();
  const before = await (await a.request("dealpilot/clients")).json();
  const beforeActivities = before.clients.find(
    (item: any) => item.id === record.id,
  ).activities;
  const sales = await a.request(
    `dealpilot/clients/${record.id}/ai-assist`,
    "POST",
    {
      mode: "first_message",
      clientReply: "",
      daysWithoutReply: null,
      additionalContext: "",
    },
  );
  assert.equal(sales.status, 200, await sales.clone().text());
  assert.equal((await sales.json()).title, "Тестовый черновик");
  const activities = await (await a.request("dealpilot/clients")).json();
  assert.deepEqual(
    activities.clients.find((item: any) => item.id === record.id).activities,
    beforeActivities,
  ); // Generating a draft does not save or send it.
});

test("missing AI configuration returns a useful 503 without leaking credentials", async () => {
  const url = process.env.API_WITHOUT_AI_URL;
  assert.ok(
    url,
    "Run via pnpm test:acceptance to start the unconfigured server.",
  );
  const a = await createTestAccount();
  const result = await fetch(`${url}/api/dealpilot/assistant`, {
    method: "POST",
    headers: { cookie: a.cookie(), "content-type": "application/json" },
    body: JSON.stringify(assistantInput),
  });
  assert.equal(result.status, 503);
  assert.match((await result.json()).error, /API-ключ/);
  const anonymous = await fetch(`${apiUrl}/api/dealpilot/assistant`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(assistantInput),
  });
  assert.equal(anonymous.status, 401);
});
