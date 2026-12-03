import assert from 'node:assert/strict';
import test from 'node:test';
import { completedAssessmentProfit, completedForecastProfit, summarizeAnalytics, type AnalyticsRecord } from './analytics.ts';

const records: AnalyticsRecord[] = [
  { id: 'd1', source: 'demo', industry: 'Мебель и оснащение', score: 82, budget: { min: 100, max: 200 }, riskLevel: 'high', forecastProfit: 25 },
  { id: 'd2', source: 'demo', industry: 'ИТ и телеком', score: null, budget: { min: 300, max: 300 }, riskLevel: 'unknown', forecastProfit: null },
  { id: 'r1', source: 'real', industry: 'Мебель и оснащение', score: 55, budget: { min: 500, max: 500 }, riskLevel: 'medium', forecastProfit: -10 },
  { id: 't1', source: 'test', industry: 'Медицина', score: 29, budget: null, riskLevel: 'low', forecastProfit: 50 },
];

test('analytics aggregates source-separated counts, known price ranges and risk levels', () => {
  const summary = summarizeAnalytics(records);
  assert.equal(summary.total, 4);
  assert.deepEqual(summary.sourceCounts, { demo: 2, real: 1, test: 1 });
  assert.equal(summary.knownBudgetCount, 3);
  assert.equal(summary.unknownBudgetCount, 1);
  assert.equal(summary.budgetMinTotal, 900);
  assert.equal(summary.budgetMaxTotal, 1000);
  assert.equal(summary.highFitCount, 1);
  assert.deepEqual(summary.riskCounts, { high: 1, medium: 1, low: 1, unknown: 1 });
});

test('industry and source filters recompute every metric without including other origins', () => {
  const summary = summarizeAnalytics(records, 'real', 'Мебель и оснащение');
  assert.equal(summary.total, 1);
  assert.equal(summary.sourceCounts.demo, 0);
  assert.equal(summary.sourceCounts.real, 1);
  assert.equal(summary.highFitCount, 0);
  assert.equal(summary.budgetMinTotal, 500);
  assert.equal(summary.forecastProfitTotal, -10);
  assert.deepEqual(summary.industryDistribution, [{ label: 'Мебель и оснащение', value: 1 }]);
});

test('forecast profit includes only completed valid calculations and preserves losses', () => {
  const complete = {
    initialPrice: 1_000,
    plannedDiscountPercent: 10,
    productCost: 500,
    logistics: 50,
    installation: 25,
    bankGuarantee: 15,
    otherCosts: 10,
  };
  assert.equal(completedForecastProfit(complete), 300);
  assert.equal(completedForecastProfit({ ...complete, productCost: null }), null);
  assert.equal(completedForecastProfit({ ...complete, logistics: -1 }), null);
  assert.equal(completedForecastProfit(null), null);
  assert.equal(summarizeAnalytics([
    { ...records[0], forecastProfit: completedForecastProfit(complete) },
    { ...records[1], forecastProfit: completedForecastProfit({ ...complete, productCost: null }) },
  ]).forecastProfitTotal, 300);
});

test('financial assessment uses the saved base scenario and excludes refundable security from profit', () => {
  const base = {
    scenarioType: 'base' as const,
    plannedPrice: 1_000,
    executionCost: 500,
    logistics: 50,
    otherCosts: 10,
    bidSecurity: 200,
    contractSecurity: 300,
    bankGuaranteeCost: 20,
  };
  assert.equal(completedAssessmentProfit(base), 420);
  assert.equal(completedAssessmentProfit({ ...base, contractSecurity: null }), null);
  assert.equal(completedAssessmentProfit({ ...base, bankGuaranteeCost: -1 }), null);
});

test('no completed finance data is shown as unknown, not zero profit', () => {
  const summary = summarizeAnalytics([{ ...records[0], forecastProfit: null }]);
  assert.equal(summary.completedFinanceCount, 0);
  assert.equal(summary.forecastProfitTotal, null);
});

test('empty analytics returns explicit zero counts and no fabricated price or profit', () => {
  const summary = summarizeAnalytics([], 'real');
  assert.equal(summary.total, 0);
  assert.equal(summary.knownBudgetCount, 0);
  assert.equal(summary.forecastProfitTotal, null);
  assert.deepEqual(summary.industryDistribution, []);
});
