import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateClientStageMetrics,
  filterClients,
  getClientReminderKind,
  sortClientsByUrgency,
  type ClientLike,
} from "./client-crm.ts";

const makeClient = (overrides: Partial<ClientLike> = {}): ClientLike => ({
  id: "client-1",
  name: "Клиент",
  contact: "",
  telegram: "",
  email: "",
  service: "",
  notes: "",
  stage: "Новый",
  budget: null,
  inquiryDate: "2026-11-01",
  nextContactDate: null,
  reminderSnoozedUntil: null,
  activities: [],
  ...overrides,
});

test("client stage funnel counts historical reached stages once, not current statuses twice", () => {
  const clients = [
    makeClient({ id: "a", stage: "Переговоры", activities: [{ type: "этап", toStage: "Новый" }, { type: "этап", toStage: "Написали" }, { type: "этап", toStage: "Переговоры" }] }),
    makeClient({ id: "b", stage: "Ответил", activities: [{ type: "этап", toStage: "Новый" }, { type: "этап", toStage: "Ответил" }] }),
    makeClient({ id: "c", stage: "Новый", activities: [{ type: "этап", toStage: "Новый" }] }),
  ];
  const metrics = calculateClientStageMetrics(clients);
  assert.deepEqual(metrics.map(({ reached }) => reached), [3, 2, 2, 1, 0, 0, 0]);
  assert.deepEqual(metrics.map(({ conversionPercent }) => conversionPercent), [100, 67, 100, 50, 0, 0, 0]);
  assert.deepEqual(calculateClientStageMetrics([]).map(({ reached, conversionPercent }) => [reached, conversionPercent]), Array.from({ length: 7 }, () => [0, 0]));
});

test("client reminders respect snooze dates and classify due and overdue follow-ups", () => {
  assert.equal(getClientReminderKind(makeClient({ nextContactDate: "2026-11-03" }), "2026-11-04"), "overdue");
  assert.equal(getClientReminderKind(makeClient({ nextContactDate: "2026-11-04" }), "2026-11-04"), "today");
  assert.equal(getClientReminderKind(makeClient({ nextContactDate: "2026-11-04", reminderSnoozedUntil: "2026-11-06" }), "2026-11-04"), "planned");
  assert.equal(getClientReminderKind(makeClient(), "2026-11-04"), "none");
});

test("client search, stage filtering, reminder filtering, and urgency sort compose", () => {
  const clients = [
    makeClient({ id: "later", name: "Пётр", stage: "Новый", nextContactDate: "2026-11-06" }),
    makeClient({ id: "today", name: "Анна", stage: "Написали", service: "Дизайн", nextContactDate: "2026-11-04" }),
    makeClient({ id: "late", name: "Иван", stage: "Ответил", email: "ivan@example.org", nextContactDate: "2026-11-02" }),
  ];
  assert.deepEqual(sortClientsByUrgency(clients, "2026-11-04").map((client) => client.id), ["late", "today", "later"]);
  assert.deepEqual(filterClients(clients, { query: "дизайн", stage: "Написали", today: "2026-11-04" }).map((client) => client.id), ["today"]);
  assert.deepEqual(filterClients(clients, { reminder: "overdue", today: "2026-11-04" }).map((client) => client.id), ["late"]);
});
