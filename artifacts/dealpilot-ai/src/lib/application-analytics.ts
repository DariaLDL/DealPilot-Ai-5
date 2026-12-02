import type { ApplicationTrackerRecord } from './my-applications';

export type ApplicationAnalyticsPeriod = 'today' | '7days' | '30days' | 'all';

export interface ApplicationAnalyticsRecord extends ApplicationTrackerRecord {
  sentDate?: string | null;
  orderAmount?: number | null;
  paidAmount?: number | null;
  responseDate?: string | null;
  responseResult?: string | null;
  completionDate?: string | null;
}

export interface ApplicationAnalytics {
  period: ApplicationAnalyticsPeriod;
  sent: number;
  answered: number;
  positive: number;
  refusals: number;
  inProgress: number;
  successful: number;
  sentToAnswerPercent: number;
  answerToSuccessPercent: number;
  undatedSent: number;
  sentTrend: Array<{ date: string; count: number }>;
  categoryDistribution: Array<{ category: string; count: number }>;
  categoryComparison: Array<{
    category: string;
    sent: number;
    answered: number;
    successful: number;
    refusals: number;
  }>;
  funnel: Array<{ stage: string; count: number }>;
  freelanceFinance: {
    potential: number;
    confirmed: number;
    received: number;
    averageCompletedOrder: number;
    knownOrderAmounts: number;
    knownPayments: number;
    completedOrdersWithAmount: number;
  };
}

export const applicationAnalyticsCategories = [
  'Вакансия',
  'Фриланс-заказ',
  'Кастинг',
  'Олимпиада',
  'Мероприятие',
  'Закупка',
] as const;

export const applicationAnalyticsAllCategories = [
  ...applicationAnalyticsCategories,
  'Другое',
] as const;

const responseStatuses = new Set(['В работе', 'Успешно', 'Отказ']);
const terminalRefusalStatus = 'Отказ';
const dayMilliseconds = 86_400_000;

function ordinal(value: string | null | undefined): number | null {
  if (!value) return null;
  const normalized = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
  const [year, month, day] = normalized.split('-').map(Number);
  const stamp = Date.UTC(year, month - 1, day);
  const parsed = new Date(stamp);
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day
    ? Math.floor(stamp / dayMilliseconds)
    : null;
}

function dateFromOrdinal(value: number): string {
  return new Date(value * dayMilliseconds).toISOString().slice(0, 10);
}

function hasRecordedResponse(record: ApplicationAnalyticsRecord): boolean {
  return Boolean(
    record.responseDate
    || record.responseResult
    || record.completionDate
    || responseStatuses.has(record.status),
  );
}

function responseOutcome(record: ApplicationAnalyticsRecord): 'positive' | 'negative' | 'neutral' | null {
  if (record.responseResult === 'Положительный') return 'positive';
  if (record.responseResult === 'Отрицательный') return 'negative';
  if (record.responseResult === 'Нейтральный') return 'neutral';
  if (record.status === terminalRefusalStatus) return 'negative';
  if (record.status === 'В работе' || record.status === 'Успешно' || record.completionDate) return 'positive';
  return null;
}

function isSuccessful(record: ApplicationAnalyticsRecord): boolean {
  return (record.status === 'Успешно' || Boolean(record.completionDate))
    && responseOutcome(record) !== 'negative';
}

function isSent(record: ApplicationAnalyticsRecord): boolean {
  return Boolean(
    record.sentDate
    || (record.status && record.status !== 'Найдено')
    || record.responseDate
    || record.responseResult
    || record.completionDate,
  );
}

function getPeriodBounds(period: ApplicationAnalyticsPeriod, today: string): { start: number; end: number } | null {
  const end = ordinal(today);
  if (end === null) return null;
  if (period === 'today') return { start: end, end };
  if (period === '7days') return { start: end - 6, end };
  if (period === '30days') return { start: end - 29, end };
  return null;
}

function sumKnown(values: Array<number | null | undefined>): number {
  const cents = values.reduce<number>((sum, value) => (
    sum + (typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) : 0)
  ), 0);
  return cents / 100;
}

export function calculateApplicationAnalytics(
  records: readonly ApplicationAnalyticsRecord[],
  period: ApplicationAnalyticsPeriod,
  today: string,
): ApplicationAnalytics {
  const sentRecords = records.filter(isSent);
  const undatedSent = sentRecords.filter((item) => ordinal(item.sentDate) === null).length;
  const bounds = period === 'all' ? null : getPeriodBounds(period, today);
  const cohort = period === 'all'
    ? sentRecords
    : bounds
      ? sentRecords.filter((item) => {
        const sentDay = ordinal(item.sentDate);
        return sentDay !== null && sentDay >= bounds.start && sentDay <= bounds.end;
      })
      : [];

  const answered = cohort.filter(hasRecordedResponse).length;
  const positive = cohort.filter((item) => responseOutcome(item) === 'positive').length;
  const refusals = cohort.filter((item) => responseOutcome(item) === 'negative').length;
  const successful = cohort.filter(isSuccessful).length;
  const categoryDistribution = applicationAnalyticsAllCategories.map((category) => ({
    category,
    count: cohort.filter((item) => item.category === category).length,
  }));
  const categoryComparison = applicationAnalyticsCategories.map((category) => {
    const categoryRecords = cohort.filter((item) => item.category === category);
    return {
      category,
      sent: categoryRecords.length,
      answered: categoryRecords.filter(hasRecordedResponse).length,
      successful: categoryRecords.filter(isSuccessful).length,
      refusals: categoryRecords.filter((item) => responseOutcome(item) === 'negative').length,
    };
  });

  const datedSent = cohort
    .map((item) => ({ date: item.sentDate?.slice(0, 10) ?? '', item }))
    .filter((entry) => ordinal(entry.date) !== null);
  const sentPerDay = new Map<string, number>();
  for (const entry of datedSent) sentPerDay.set(entry.date, (sentPerDay.get(entry.date) ?? 0) + 1);
  let sentTrend: Array<{ date: string; count: number }>;
  if (bounds) {
    sentTrend = [];
    for (let day = bounds.start; day <= bounds.end; day += 1) {
      const date = dateFromOrdinal(day);
      sentTrend.push({ date, count: sentPerDay.get(date) ?? 0 });
    }
  } else {
    sentTrend = [...sentPerDay.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, count]) => ({ date, count }));
  }

  const freelanceRecords = cohort.filter((item) => item.category === 'Фриланс-заказ');
  const potentialRecords = freelanceRecords.filter((item) => responseOutcome(item) !== 'negative');
  const confirmedRecords = freelanceRecords.filter((item) => (
    item.status === 'В работе' || isSuccessful(item)
  ) && responseOutcome(item) !== 'negative');
  const completedWithAmount = freelanceRecords.filter((item) => isSuccessful(item) && item.orderAmount != null);
  const completedOrderSum = sumKnown(completedWithAmount.map((item) => item.orderAmount));
  const knownOrderAmounts = freelanceRecords.filter((item) => item.orderAmount != null).length;
  const knownPayments = freelanceRecords.filter((item) => item.paidAmount != null).length;

  return {
    period,
    sent: cohort.length,
    answered,
    positive,
    refusals,
    inProgress: cohort.filter((item) => item.status === 'В работе').length,
    successful,
    sentToAnswerPercent: cohort.length ? (answered / cohort.length) * 100 : 0,
    answerToSuccessPercent: answered ? (successful / answered) * 100 : 0,
    undatedSent,
    sentTrend,
    categoryDistribution: categoryDistribution.filter(({ count }) => count > 0 || cohort.length === 0),
    categoryComparison,
    funnel: [
      { stage: 'Отправлено', count: cohort.length },
      { stage: 'Ответ получен', count: answered },
      { stage: 'Успешно', count: successful },
    ],
    freelanceFinance: {
      potential: sumKnown(potentialRecords.map((item) => item.orderAmount)),
      confirmed: sumKnown(confirmedRecords.map((item) => item.orderAmount)),
      received: sumKnown(freelanceRecords.map((item) => item.paidAmount)),
      averageCompletedOrder: completedWithAmount.length ? completedOrderSum / completedWithAmount.length : 0,
      knownOrderAmounts,
      knownPayments,
      completedOrdersWithAmount: completedWithAmount.length,
    },
  };
}
