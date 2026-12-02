import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateApplicationAnalytics, type ApplicationAnalyticsRecord } from './application-analytics.ts';

const today = '2026-11-02';
const record = (overrides: Partial<ApplicationAnalyticsRecord>): ApplicationAnalyticsRecord => ({
  title: 'Тестовая запись',
  category: 'Вакансия',
  organization: '',
  link: '',
  status: 'Найдено',
  sentDate: null,
  lastContactDate: null,
  nextActionDate: null,
  orderAmount: null,
  paidAmount: null,
  responseDate: null,
  responseResult: null,
  completionDate: null,
  comment: '',
  addedAt: '2026-11-02T09:00:00.000Z',
  ...overrides,
});

test('empty workspaces return zero metrics, zero rates, and empty trends', () => {
  const analytics = calculateApplicationAnalytics([], 'all', today);
  assert.equal(analytics.sent, 0);
  assert.equal(analytics.answered, 0);
  assert.equal(analytics.sentToAnswerPercent, 0);
  assert.equal(analytics.answerToSuccessPercent, 0);
  assert.deepEqual(analytics.sentTrend, []);
  assert.equal(analytics.freelanceFinance.potential, 0);
  assert.equal(analytics.freelanceFinance.received, 0);
  assert.deepEqual(analytics.funnel.map(({ count }) => count), [0, 0, 0]);
});

test('awaiting an answer is not an answer, while an explicit response date or result is', () => {
  const analytics = calculateApplicationAnalytics([
    record({ status: 'Найдено' }),
    record({ status: 'Ожидаю ответа', sentDate: '2026-11-02' }),
    record({ status: 'Ожидаю ответа', sentDate: '2026-11-02', responseDate: '2026-11-02' }),
    record({ status: 'Отправлено', sentDate: '2026-11-02', responseResult: 'Нейтральный' }),
  ], 'all', today);
  assert.equal(analytics.sent, 3);
  assert.equal(analytics.answered, 2);
  assert.equal(analytics.positive, 0);
  assert.equal(analytics.refusals, 0);
  assert.equal(analytics.sentToAnswerPercent, (2 / 3) * 100);
});

test('changing a single record status updates counts without duplicating the application', () => {
  const sent = record({ status: 'Отправлено', sentDate: '2026-11-02' });
  const before = calculateApplicationAnalytics([sent], 'all', today);
  const after = calculateApplicationAnalytics([
    { ...sent, status: 'В работе', responseDate: '2026-11-02' },
  ], 'all', today);
  assert.deepEqual([before.sent, before.answered, before.inProgress], [1, 0, 0]);
  assert.deepEqual([after.sent, after.answered, after.positive, after.inProgress], [1, 1, 1, 1]);
});

test('completion is response evidence and explicitly entered zero amounts remain known values', () => {
  const analytics = calculateApplicationAnalytics([
    record({
      category: 'Фриланс-заказ',
      status: 'Успешно',
      sentDate: '2026-11-02',
      completionDate: '2026-11-02',
      orderAmount: 0,
      paidAmount: 0,
    }),
  ], 'all', today);
  assert.deepEqual([analytics.sent, analytics.answered, analytics.successful], [1, 1, 1]);
  assert.equal(analytics.freelanceFinance.knownOrderAmounts, 1);
  assert.equal(analytics.freelanceFinance.knownPayments, 1);
  assert.equal(analytics.freelanceFinance.averageCompletedOrder, 0);
});

test('metrics, mutually exclusive answer outcomes, funnel, and freelance partial payments use saved records', () => {
  const analytics = calculateApplicationAnalytics([
    record({ status: 'Найдено', category: 'Фриланс-заказ', orderAmount: 50_000 }),
    record({
      title: 'В работе',
      category: 'Фриланс-заказ',
      status: 'В работе',
      sentDate: '2026-11-01',
      responseDate: '2026-11-02',
      responseResult: 'Положительный',
      orderAmount: 1_000,
      paidAmount: 250,
    }),
    record({
      title: 'Завершённый заказ',
      category: 'Фриланс-заказ',
      status: 'Успешно',
      sentDate: '2026-11-02',
      responseDate: '2026-11-02',
      responseResult: 'Положительный',
      completionDate: '2026-11-02',
      orderAmount: 3_000,
      paidAmount: 900,
    }),
    record({
      title: 'Отказанный заказ',
      category: 'Фриланс-заказ',
      status: 'Отказ',
      sentDate: '2026-11-02',
      responseDate: '2026-11-02',
      responseResult: 'Отрицательный',
      orderAmount: 5_000,
    }),
    record({
      title: 'Отказ вакансии',
      category: 'Вакансия',
      status: 'Отказ',
      sentDate: '2026-11-02',
      responseResult: null,
    }),
  ], 'all', today);

  assert.deepEqual(
    [analytics.sent, analytics.answered, analytics.positive, analytics.refusals, analytics.inProgress, analytics.successful],
    [4, 4, 2, 2, 1, 1],
  );
  assert.equal(analytics.sentToAnswerPercent, 100);
  assert.equal(analytics.answerToSuccessPercent, 25);
  assert.deepEqual(analytics.funnel.map(({ count }) => count), [4, 4, 1]);
  assert.equal(analytics.freelanceFinance.potential, 4_000);
  assert.equal(analytics.freelanceFinance.confirmed, 4_000);
  assert.equal(analytics.freelanceFinance.received, 1_150);
  assert.equal(analytics.freelanceFinance.averageCompletedOrder, 3_000);
  assert.equal(analytics.freelanceFinance.knownOrderAmounts, 3);
  assert.equal(analytics.freelanceFinance.knownPayments, 2);
});

test('period filters use sentDate, include boundary dates, and disclose records without a send date', () => {
  const entries = [
    record({ status: 'Отправлено', sentDate: '2026-11-02' }),
    record({ status: 'Отправлено', sentDate: '2026-10-27' }),
    record({ status: 'Отправлено', sentDate: '2026-10-04' }),
    record({ status: 'Отправлено', sentDate: '2026-10-03' }),
    record({ status: 'Отправлено', sentDate: null, addedAt: '2026-11-02T10:00:00.000Z' }),
  ];
  const week = calculateApplicationAnalytics(entries, '7days', today);
  const month = calculateApplicationAnalytics(entries, '30days', today);
  const all = calculateApplicationAnalytics(entries, 'all', today);
  assert.equal(week.sent, 2);
  assert.equal(week.undatedSent, 1);
  assert.equal(week.sentTrend.length, 7);
  assert.equal(week.sentTrend.find(({ date }) => date === '2026-10-27')?.count, 1);
  assert.equal(month.sent, 3);
  assert.equal(all.sent, 5);
  assert.equal(all.undatedSent, 1);
  assert.equal(all.sentTrend.some(({ date }) => date === '2026-10-03'), true);
});
