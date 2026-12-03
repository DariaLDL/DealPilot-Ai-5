import assert from "node:assert/strict";
import test from "node:test";
import type { DealPilotCalendarEvent } from "@workspace/api-client-react";
import {
  dateOnly,
  getCalendarEventStatus,
  getWeekEvents,
  monthGridDays,
  shiftMonth,
  weekDateKeys,
} from "./calendar.ts";

const event = (overrides: Partial<DealPilotCalendarEvent> = {}): DealPilotCalendarEvent => ({
  id: "event-1",
  sourceId: "00000000-0000-4000-8000-000000000001",
  eventType: "personal_task",
  title: "Задача",
  description: "",
  dueDate: "2026-11-04",
  status: "Запланировано",
  taskStatus: "Запланировано",
  clientName: "",
  sourceLabel: "Личная задача",
  sourcePath: "",
  sourceUrl: "",
  ...overrides,
});

test("month grid starts on Monday, always fills six rows, and handles month edges", () => {
  const days = monthGridDays(2026, 11);
  assert.equal(days.length, 42);
  assert.equal(days[0]!.date, "2026-10-26");
  assert.equal(days[0]!.inMonth, false);
  assert.equal(days[6]!.date, "2026-11-01");
  assert.equal(days[6]!.inMonth, true);
  assert.equal(days[35]!.date, "2026-11-30");
  assert.equal(days[35]!.inMonth, true);
  assert.equal(days[41]!.date, "2026-12-06");
});

test("calendar grid includes leap day and month navigation crosses years", () => {
  const february = monthGridDays(2024, 2);
  assert.ok(february.some((day) => day.date === "2024-02-29" && day.inMonth));
  assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftMonth(2027, 1, -1), { year: 2026, month: 12 });
});

test("weekly range is Monday through Sunday for every selected weekday", () => {
  assert.deepEqual(weekDateKeys("2026-11-04"), [
    "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05",
    "2026-11-06", "2026-11-07", "2026-11-08",
  ]);
  assert.equal(weekDateKeys("2026-11-08")[0], "2026-11-02");
});

test("overdue status is date-derived but completed status stays completed", () => {
  assert.equal(getCalendarEventStatus(event({ dueDate: "2026-11-03" }), "2026-11-04"), "Просрочено");
  assert.equal(getCalendarEventStatus(event({ dueDate: "2026-11-04" }), "2026-11-04"), "Запланировано");
  assert.equal(getCalendarEventStatus(event({ dueDate: "2026-11-03", status: "Выполнено" }), "2026-11-04"), "Выполнено");
  assert.equal(getCalendarEventStatus(event({ status: "Просрочено", taskStatus: "В работе" }), "2026-11-04"), "В работе");
});

test("weekly list contains only that week, sorts by date and urgency, and does not mutate input", () => {
  const events = [
    event({ id: "later", title: "Позже", dueDate: "2026-11-06" }),
    event({ id: "done", title: "Готово", dueDate: "2026-11-04", status: "Выполнено", taskStatus: "Выполнено" }),
    event({ id: "late", title: "Просрочено", dueDate: "2026-11-03" }),
    event({ id: "outside", title: "Вне недели", dueDate: "2026-11-10" }),
    event({ id: "working", title: "В работе", dueDate: "2026-11-04", status: "В работе", taskStatus: "В работе" }),
  ];
  const result = getWeekEvents(events, "2026-11-04", "2026-11-04");
  assert.deepEqual(result.map((item) => item.id), ["late", "working", "done", "later"]);
  assert.deepEqual(events.map((item) => item.id), ["later", "done", "late", "outside", "working"]);
});

test("date-only parsing ignores time suffixes from API date serialization", () => {
  assert.equal(dateOnly("2026-11-04T00:00:00.000Z"), "2026-11-04");
});
