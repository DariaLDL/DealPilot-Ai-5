export type FinanceEntryKind = "planned_income" | "income" | "expense" | "commission";
export type FinanceGoalPeriod = "week" | "month" | "year";

export interface FinanceProjectRecord {
  id: string;
  name: string;
  clientId: string | null;
  applicationId: string | null;
  contractAmount: number | null;
  notes: string;
  clientName: string | null;
  applicationTitle: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceEntryRecord {
  id: string;
  projectId: string;
  kind: FinanceEntryKind;
  amount: number;
  entryDate: string | null;
  description: string;
  origin: "manual" | "application_import";
  createdAt: string;
  updatedAt: string;
}

export interface FinanceGoalRecord {
  id: string;
  targetAmount: number;
  period: FinanceGoalPeriod;
  updatedAt: string;
}

export interface FinanceProjectSummary {
  project: FinanceProjectRecord;
  plannedIncome: number;
  receivedIncome: number;
  expenses: number;
  commissions: number;
  totalCosts: number;
  outstanding: number | null;
  overpaid: number;
  actualResult: number | null;
  projectedResult: number | null;
  hasActualOperations: boolean;
}

export interface FinanceClientSummary {
  clientId: string | null;
  clientName: string;
  projectCount: number;
  contractAmount: number;
  plannedIncome: number;
  receivedIncome: number;
  expenses: number;
  commissions: number;
  outstanding: number;
  actualResult: number | null;
  projectedResult: number;
  projectsWithUnknownContractAmount: number;
}

export interface FinanceOverview {
  projectSummaries: FinanceProjectSummary[];
  clientSummaries: FinanceClientSummary[];
  totals: {
    plannedIncome: number;
    receivedIncome: number;
    expenses: number;
    commissions: number;
    outstanding: number;
    projectsWithUnknownContractAmount: number;
    actualResult: number | null;
    projectedResult: number;
    projectsWithActualOperations: number;
  };
}

export interface IncomeChartPoint {
  key: string;
  label: string;
  actual: number;
  planned: number;
}

const toCents = (amount: number): bigint => BigInt(Math.round(amount * 100));
const fromCents = (cents: bigint): number => Number(cents) / 100;
const sumCents = (amounts: number[]): bigint => amounts.reduce((total, amount) => total + toCents(amount), 0n);

function clampZero(value: bigint): bigint {
  return value < 0n ? 0n : value;
}

export function summarizeFinance(
  projects: FinanceProjectRecord[],
  entries: FinanceEntryRecord[],
): FinanceOverview {
  const projectSummaries = projects.map((project) => {
    const related = entries.filter((entry) => entry.projectId === project.id);
    const planned = sumCents(related.filter((entry) => entry.kind === "planned_income").map((entry) => entry.amount));
    const received = sumCents(related.filter((entry) => entry.kind === "income").map((entry) => entry.amount));
    const expenses = sumCents(related.filter((entry) => entry.kind === "expense").map((entry) => entry.amount));
    const commissions = sumCents(related.filter((entry) => entry.kind === "commission").map((entry) => entry.amount));
    const costs = expenses + commissions;
    const actualRows = related.filter((entry) => entry.kind === "income" || entry.kind === "expense" || entry.kind === "commission");
    const contract = project.contractAmount === null ? null : toCents(project.contractAmount);
    return {
      project,
      plannedIncome: fromCents(planned),
      receivedIncome: fromCents(received),
      expenses: fromCents(expenses),
      commissions: fromCents(commissions),
      totalCosts: fromCents(costs),
      outstanding: contract === null ? null : fromCents(clampZero(contract - received)),
      overpaid: contract === null ? 0 : fromCents(clampZero(received - contract)),
      actualResult: actualRows.length ? fromCents(received - costs) : null,
      projectedResult: contract === null ? null : fromCents(contract - costs),
      hasActualOperations: actualRows.length > 0,
    };
  });

  const sumBy = (field: "plannedIncome" | "receivedIncome" | "expenses" | "commissions") =>
    fromCents(sumCents(projectSummaries.map((summary) => summary[field])));
  const actual = projectSummaries.filter((summary) => summary.hasActualOperations);
  const projected = projectSummaries.filter((summary) => summary.projectedResult !== null);
  const clientGroups = new Map<string, FinanceProjectSummary[]>();
  for (const summary of projectSummaries) {
    const groupKey = summary.project.clientId ?? "__unlinked__";
    clientGroups.set(groupKey, [...(clientGroups.get(groupKey) ?? []), summary]);
  }
  const clientSummaries = [...clientGroups.entries()].map(([clientId, summaries]) => {
    const actualRows = summaries.filter((summary) => summary.hasActualOperations);
    return {
      clientId: clientId === "__unlinked__" ? null : clientId,
      clientName: summaries.find((summary) => summary.project.clientName)?.project.clientName ?? "Клиент не указан",
      projectCount: summaries.length,
      contractAmount: fromCents(sumCents(summaries.flatMap((summary) =>
        summary.project.contractAmount === null ? [] : [summary.project.contractAmount],
      ))),
      plannedIncome: fromCents(sumCents(summaries.map((summary) => summary.plannedIncome))),
      receivedIncome: fromCents(sumCents(summaries.map((summary) => summary.receivedIncome))),
      expenses: fromCents(sumCents(summaries.map((summary) => summary.expenses))),
      commissions: fromCents(sumCents(summaries.map((summary) => summary.commissions))),
      outstanding: fromCents(sumCents(summaries.flatMap((summary) =>
        summary.outstanding === null ? [] : [summary.outstanding],
      ))),
      actualResult: actualRows.length
        ? fromCents(sumCents(actualRows.map((summary) => summary.actualResult ?? 0)))
        : null,
      projectedResult: fromCents(sumCents(summaries.flatMap((summary) =>
        summary.projectedResult === null ? [] : [summary.projectedResult],
      ))),
      projectsWithUnknownContractAmount: summaries.filter((summary) => summary.project.contractAmount === null).length,
    };
  }).sort((a, b) => b.receivedIncome - a.receivedIncome || a.clientName.localeCompare(b.clientName, "ru"));
  return {
    projectSummaries,
    clientSummaries,
    totals: {
      plannedIncome: sumBy("plannedIncome"),
      receivedIncome: sumBy("receivedIncome"),
      expenses: sumBy("expenses"),
      commissions: sumBy("commissions"),
      outstanding: fromCents(sumCents(projectSummaries.flatMap((summary) =>
        summary.outstanding === null ? [] : [summary.outstanding],
      ))),
      projectsWithUnknownContractAmount: projectSummaries.filter((summary) => summary.outstanding === null).length,
      actualResult: actual.length
        ? fromCents(sumCents(actual.map((summary) => summary.actualResult ?? 0)))
        : null,
      projectedResult: fromCents(sumCents(projected.map((summary) => summary.projectedResult ?? 0))),
      projectsWithActualOperations: actual.length,
    },
  };
}

function parseLocalDate(value: string): Date | null {
  const dateOnly = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return null;
  const [year, month, day] = dateOnly.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  return date.getFullYear() === year && date.getMonth() === month! - 1 && date.getDate() === day
    ? date
    : null;
}

function formatKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfCurrentPeriod(period: FinanceGoalPeriod, now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "week") {
    const mondayOffset = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - mondayOffset);
  } else if (period === "month") {
    start.setDate(1);
  } else {
    start.setMonth(0, 1);
  }
  return start;
}

export function incomePeriodRange(period: FinanceGoalPeriod, now = new Date()): { start: Date; end: Date } {
  const start = startOfCurrentPeriod(period, now);
  let end: Date;
  if (period === "week") {
    end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  } else if (period === "month") {
    end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  } else {
    end = new Date(start.getFullYear(), 11, 31);
  }
  return { start, end };
}

function dateInRange(date: Date, start: Date, end: Date): boolean {
  return date >= start && date <= end;
}

export function buildIncomeChart(
  entries: FinanceEntryRecord[],
  period: FinanceGoalPeriod,
  now = new Date(),
): IncomeChartPoint[] {
  const { start, end } = incomePeriodRange(period, now);
  const buckets = new Map<string, IncomeChartPoint>();
  if (period === "year") {
    for (let month = 0; month < 12; month++) {
      const date = new Date(start.getFullYear(), month, 1);
      const key = `${date.getFullYear()}-${String(month + 1).padStart(2, "0")}`;
      buckets.set(key, { key, label: new Intl.DateTimeFormat("ru-RU", { month: "short" }).format(date), actual: 0, planned: 0 });
    }
  } else {
    for (let date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
      const key = formatKey(date);
      buckets.set(key, { key, label: new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(date), actual: 0, planned: 0 });
    }
  }

  for (const entry of entries) {
    if (entry.kind !== "income" && entry.kind !== "planned_income") continue;
    if (!entry.entryDate) continue;
    const date = parseLocalDate(entry.entryDate);
    if (!date || !dateInRange(date, start, end)) continue;
    const dateOnly = entry.entryDate.slice(0, 10);
    const key = period === "year" ? dateOnly.slice(0, 7) : dateOnly;
    const bucket = buckets.get(key);
    if (!bucket) continue;
    if (entry.kind === "income") bucket.actual = fromCents(toCents(bucket.actual) + toCents(entry.amount));
    else bucket.planned = fromCents(toCents(bucket.planned) + toCents(entry.amount));
  }
  return [...buckets.values()];
}

export function goalProgress(
  entries: FinanceEntryRecord[],
  goal: Pick<FinanceGoalRecord, "targetAmount" | "period"> | null,
  now = new Date(),
): { received: number; percentage: number; remaining: number; undatedIncome: number } | null {
  if (!goal) return null;
  const { start, end } = incomePeriodRange(goal.period, now);
  const datedIncome = entries.filter((entry) => entry.kind === "income" && entry.entryDate)
    .filter((entry) => {
      const date = parseLocalDate(entry.entryDate!);
      return date !== null && dateInRange(date, start, end);
    });
  const receivedCents = sumCents(datedIncome.map((entry) => entry.amount));
  const targetCents = toCents(goal.targetAmount);
  const undatedIncome = sumCents(entries.filter((entry) =>
    entry.kind === "income" && entry.entryDate === null,
  ).map((entry) => entry.amount));
  const percentage = targetCents <= 0n
    ? 0
    : Number((receivedCents * 10_000n) / targetCents) / 100;
  return {
    received: fromCents(receivedCents),
    percentage: Math.min(100, percentage),
    remaining: fromCents(clampZero(targetCents - receivedCents)),
    undatedIncome: fromCents(undatedIncome),
  };
}

function csvCell(value: string | number | null): string {
  let text = value === null ? "" : String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function amountCell(amount: number | null): string {
  return amount === null
    ? ""
    : new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

export function buildFinanceReportCsv(
  projects: FinanceProjectRecord[],
  entries: FinanceEntryRecord[],
): string {
  const summaries = summarizeFinance(projects, entries).projectSummaries;
  const headers = [
    "Проект",
    "Клиент",
    "Заявка",
    "Стоимость заказа, ₽",
    "Плановые поступления, ₽",
    "Фактические поступления, ₽",
    "Задолженность, ₽",
    "Расходы, ₽",
    "Комиссии, ₽",
    "Результат по внесённым операциям, ₽",
    "Прогноз после учтённых расходов, ₽",
    "Тип операции",
    "Сумма операции, ₽",
    "Дата операции",
    "Описание операции",
  ];
  const rows: Array<Array<string | number | null>> = [];
  for (const summary of summaries) {
    const related = entries.filter((entry) => entry.projectId === summary.project.id);
    const transactionRows = related.length ? related : [null];
    for (const entry of transactionRows) {
      rows.push([
        summary.project.name,
        summary.project.clientName,
        summary.project.applicationTitle,
        summary.project.contractAmount === null ? null : amountCell(summary.project.contractAmount),
        amountCell(summary.plannedIncome),
        amountCell(summary.receivedIncome),
        summary.outstanding === null ? null : amountCell(summary.outstanding),
        amountCell(summary.expenses),
        amountCell(summary.commissions),
        summary.actualResult === null ? null : amountCell(summary.actualResult),
        summary.projectedResult === null ? null : amountCell(summary.projectedResult),
        entry?.kind ?? null,
        entry ? amountCell(entry.amount) : null,
        entry?.entryDate?.slice(0, 10) ?? null,
        entry?.description ?? null,
      ]);
    }
  }
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n")}`;
}

export function periodLabel(period: FinanceGoalPeriod): string {
  return period === "week" ? "неделя" : period === "month" ? "месяц" : "год";
}
