import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCompareSelection,
  chooseComparisonConclusion,
  getComparisonHighlights,
  toggleComparisonSelection,
  type ComparisonMetricRow,
} from './opportunity-comparison.ts';

test('selection toggles uniquely and cannot exceed five opportunities', () => {
  let selected: string[] = [];
  for (let index = 1; index <= 5; index += 1) {
    selected = toggleComparisonSelection(selected, `dp-${index}`, true);
  }
  assert.equal(selected.length, 5);
  assert.deepEqual(toggleComparisonSelection(selected, 'dp-6', true), selected);
  assert.deepEqual(toggleComparisonSelection(selected, 'dp-3', true), selected);
  assert.deepEqual(toggleComparisonSelection(selected, 'dp-3', false), ['dp-1', 'dp-2', 'dp-4', 'dp-5']);
});

test('comparison can open only for two through five selected purchases', () => {
  assert.equal(canCompareSelection([]), false);
  assert.equal(canCompareSelection(['a']), false);
  assert.equal(canCompareSelection(['a', 'b']), true);
  assert.equal(canCompareSelection(['a', 'b', 'c', 'd', 'e']), true);
  assert.equal(canCompareSelection(['a', 'b', 'c', 'd', 'e', 'f']), false);
});

test('financial and risk highlights never treat missing or unknown data as advantageous', () => {
  const rows: ComparisonMetricRow[] = [
    { id: 'a', title: 'A', score: 90, risk: 'unknown', potentialProfit: null, revenueMarginPercent: null },
    { id: 'b', title: 'B', score: 75, risk: 'medium', potentialProfit: 20_000, revenueMarginPercent: 8 },
    { id: 'c', title: 'C', score: 75, risk: 'low', potentialProfit: -1_000, revenueMarginPercent: -1 },
  ];
  assert.deepEqual(getComparisonHighlights(rows), { score: 90, risk: 'low', profit: 20_000, margin: 8 });
});

test('comparison conclusion reports missing finance instead of inventing a winner by profit', () => {
  const rows: ComparisonMetricRow[] = [
    { id: 'a', title: 'A', score: 72, risk: 'medium', potentialProfit: null, revenueMarginPercent: null },
    { id: 'b', title: 'B', score: 88, risk: 'unknown', potentialProfit: null, revenueMarginPercent: null },
  ];
  assert.deepEqual(chooseComparisonConclusion(rows), { kind: 'no-financial-data', candidate: rows[1] });
});

test('positive financial outcomes are preferred; losses do not become recommendations', () => {
  const rows: ComparisonMetricRow[] = [
    { id: 'a', title: 'A', score: 92, risk: 'high', potentialProfit: -10_000, revenueMarginPercent: -3 },
    { id: 'b', title: 'B', score: 70, risk: 'medium', potentialProfit: 4_000, revenueMarginPercent: 2 },
  ];
  assert.equal(chooseComparisonConclusion(rows).kind, 'profitable');
  assert.equal(chooseComparisonConclusion(rows).candidate?.id, 'b');
  assert.equal(chooseComparisonConclusion([rows[0]]).kind, 'no-positive-profit');
});
