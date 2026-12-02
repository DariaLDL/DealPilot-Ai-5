import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFinanceReportCsv,
  buildIncomeChart,
  goalProgress,
  incomePeriodRange,
  summarizeFinance,
  type FinanceEntryRecord,
  type FinanceProjectRecord,
} from "./my-finances.ts";

const project = (overrides: Partial<FinanceProjectRecord> = {}): FinanceProjectRecord => ({
  id: "project-1",
  name: "Редизайн каталога",
  clientId: "client-1",
  applicationId: null,
  contractAmount: 1000,
  notes: "",
  clientName: "Студия Север",
  applicationTitle: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

const entry = (overrides: Partial<FinanceEntryRecord> = {}): FinanceEntryRecord => ({
  id: "entry-1",
  projectId: "project-1",
  kind: "income",
  amount: 500,
  entryDate: "2026-02-03",
  description: "",
  origin: "manual",
  createdAt: "2026-02-03T00:00:00.000Z",
  updatedAt: "2026-02-03T00:00:00.000Z",
  ...overrides,
});

test("partial payments, planned receipts, expenses and commissions calculate separately", () => {
  const summary = summarizeFinance([project()], [
    entry({ id: "advance", amount: 200 }),
    entry({ id: "payment", amount: 300, entryDate: "2026-02-04" }),
    entry({ id: "plan", kind: "planned_income", amount: 500, entryDate: "2026-02-09" }),
    entry({ id: "expense", kind: "expense", amount: 100 }),
    entry({ id: "fee", kind: "commission", amount: 10 }),
  ]);
  const row = summary.projectSummaries[0]!;
  assert.deepEqual({
    plan: row.plannedIncome,
    received: row.receivedIncome,
    debt: row.outstanding,
    expenses: row.expenses,
    commission: row.commissions,
    actualResult: row.actualResult,
    projectedResult: row.projectedResult,
  }, {
    plan: 500,
    received: 500,
    debt: 500,
    expenses: 100,
    commission: 10,
    actualResult: 390,
    projectedResult: 890,
  });
  assert.equal(summary.totals.receivedIncome, 500);
});

test("unknown order amounts stay unknown; an imported payment without a date is not charted", () => {
  const summary = summarizeFinance([project({ contractAmount: null })], [
    entry({ amount: 125, entryDate: null, origin: "application_import" }),
  ]);
  assert.equal(summary.projectSummaries[0]?.outstanding, null);
  assert.equal(summary.projectSummaries[0]?.projectedResult, null);
  assert.equal(summary.projectSummaries[0]?.receivedIncome, 125);
  assert.equal(summary.totals.projectsWithUnknownContractAmount, 1);
  const chart = buildIncomeChart([
    entry({ amount: 125, entryDate: null, origin: "application_import" }),
  ], "month", new Date(2026, 1, 4));
  assert.equal(chart.reduce((sum, point) => sum + point.actual, 0), 0);
  assert.equal(goalProgress([
    entry({ amount: 125, entryDate: null, origin: "application_import" }),
  ], { targetAmount: 1000, period: "month" }, new Date(2026, 1, 4))?.undatedIncome, 125);
});

test("income is grouped by Monday-based week, current month and current year", () => {
  const now = new Date(2026, 1, 4);
  const records = [
    entry({ id: "monday", amount: 100, entryDate: "2026-02-02" }),
    entry({ id: "sunday", amount: 200, entryDate: "2026-02-08" }),
    entry({ id: "next-week", amount: 400, entryDate: "2026-02-09" }),
    entry({ id: "planned", kind: "planned_income", amount: 300, entryDate: "2026-02-06" }),
  ];
  const week = buildIncomeChart(records, "week", now);
  assert.equal(week.length, 7);
  assert.equal(week.reduce((sum, point) => sum + point.actual, 0), 300);
  assert.equal(week.reduce((sum, point) => sum + point.planned, 0), 300);
  assert.deepEqual(incomePeriodRange("week", now), {
    start: new Date(2026, 1, 2),
    end: new Date(2026, 1, 8),
  });
  assert.equal(buildIncomeChart(records, "month", now).length, 28);
  assert.equal(buildIncomeChart(records, "year", now).length, 12);
  assert.equal(buildIncomeChart(records, "year", now)[1]?.actual, 700);
});

test("goal progress uses dated actual receipts and caps the indicator at 100 percent", () => {
  const records = [
    entry({ amount: 250, entryDate: "2026-02-03" }),
    entry({ id: "planned", kind: "planned_income", amount: 800, entryDate: "2026-02-04" }),
    entry({ id: "outside", amount: 500, entryDate: "2026-01-31" }),
  ];
  assert.deepEqual(goalProgress(records, { targetAmount: 1000, period: "month" }, new Date(2026, 1, 4)), {
    received: 250,
    percentage: 25,
    remaining: 750,
    undatedIncome: 0,
  });
  assert.equal(goalProgress([entry({ amount: 1500 })], { targetAmount: 1000, period: "month" }, new Date(2026, 1, 4))?.percentage, 100);
  assert.equal(goalProgress(records, null), null);
});

test("profit and outstanding balances aggregate by client across projects", () => {
  const summary = summarizeFinance([
    project(),
    project({ id: "project-2", name: "Поддержка", contractAmount: 2000 }),
    project({ id: "project-3", clientId: null, clientName: null, contractAmount: null }),
  ], [
    entry({ amount: 500 }),
    entry({ id: "second-income", projectId: "project-2", amount: 700 }),
    entry({ id: "second-expense", projectId: "project-2", kind: "expense", amount: 100 }),
  ]);
  const client = summary.clientSummaries.find((row) => row.clientId === "client-1")!;
  assert.equal(client.projectCount, 2);
  assert.equal(client.receivedIncome, 1200);
  assert.equal(client.outstanding, 1800);
  assert.equal(client.actualResult, 1100);
  assert.equal(summary.clientSummaries.find((row) => row.clientId === null)?.projectsWithUnknownContractAmount, 1);
});

test("CSV includes project and transaction detail, preserves Cyrillic, and blocks spreadsheet formulas", () => {
  const csv = buildFinanceReportCsv([
    project({ name: '=HYPERLINK("https://example.test")', notes: "игнор" }),
  ], [entry({ description: "аванс; первая часть\nпроверено" })]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /Проект;Клиент;Заявка/);
  assert.match(csv, /Студия Север/);
  assert.match(csv, /Редизайн каталога|HYPERLINK/);
  assert.match(csv, /application_import|income/);
  assert.match(csv, /'=/);
  assert.match(csv, /"аванс; первая часть\nпроверено"/);
});
