import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFinancialAssessment,
  blankFinancialScenario,
  FINANCIAL_SCENARIO_TYPES,
  validateFinancialAssessment,
  type FinancialScenarioInput,
} from './financial-assessment.ts';

const baseline: FinancialScenarioInput = {
  scenarioType: 'base',
  plannedPrice: 1_000_000,
  executionCost: 500_000,
  logistics: 50_000,
  otherCosts: 20_000,
  bidSecurity: 100_000,
  contractSecurity: 200_000,
  bankGuaranteeCost: 10_000,
};

test('refundable securities are excluded from expenses and profit but included in temporary reserve', () => {
  assert.deepEqual(calculateFinancialAssessment(baseline), {
    expensesExcludingRefundableSecurity: 580_000,
    potentialProfit: 420_000,
    revenueMarginPercent: 42,
    temporaryReserve: 300_000,
    unprofitable: false,
  });
});

test('unknown costs are not treated as zero and unknown securities do not produce a reserve estimate', () => {
  const result = calculateFinancialAssessment({
    ...baseline,
    executionCost: null,
    contractSecurity: null,
  });
  assert.equal(result.expensesExcludingRefundableSecurity, null);
  assert.equal(result.potentialProfit, null);
  assert.equal(result.temporaryReserve, null);
});

test('negative profit is flagged and a zero offer price has no revenue-margin percentage', () => {
  const result = calculateFinancialAssessment({
    ...baseline,
    plannedPrice: 0,
    executionCost: 10_000,
    logistics: 0,
    otherCosts: 0,
    bankGuaranteeCost: 0,
  });
  assert.equal(result.potentialProfit, -10_000);
  assert.equal(result.revenueMarginPercent, null);
  assert.equal(result.unprofitable, true);
});

test('three independent scenarios validate and malformed amounts fail validation', () => {
  const scenarios = FINANCIAL_SCENARIO_TYPES.map((scenarioType) => ({ ...baseline, scenarioType }));
  assert.equal(validateFinancialAssessment(scenarios), null);
  assert.match(validateFinancialAssessment(scenarios.map((scenario) => ({ ...scenario, plannedPrice: -1 }))) ?? '', /от 0/);
  assert.match(validateFinancialAssessment(scenarios.slice(0, 2)) ?? '', /все три/);
});

test('only a known card price is prefilled; unknown price remains unknown', () => {
  assert.equal(blankFinancialScenario('base', 250_000).plannedPrice, 250_000);
  assert.equal(blankFinancialScenario('optimistic', null).plannedPrice, null);
});
