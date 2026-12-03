import test from 'node:test';
import assert from 'node:assert/strict';
import { assessBudget, matchesBudgetFilter, readBudget } from './budget.ts';

const company = { minBudgetRub: 100_000, maxBudgetRub: 1_000_000 };

test('the requested 850000–1450000 interval is partial and cannot prove the contract price', () => {
  const result = assessBudget({ budgetMin: 850_000, budgetMax: 1_450_000 }, company);
  assert.equal(result.status, 'partial');
  assert.equal(result.label, 'Частичное соответствие — требуется проверка');
  assert.equal(result.allowed, true);
  assert.equal(result.requiresReview, true);
  assert.deepEqual(result.overlap, { min: 850_000, max: 1_000_000 });
  assert.match(result.explanation, /не доказывает возможность заключить контракт/);
});

test('a contained or equal interval fits', () => {
  for (const [min, max] of [[100_000, 1_000_000], [200_000, 900_000]]) {
    const result = assessBudget({ budgetMin: min, budgetMax: max }, company);
    assert.equal(result.status, 'fits');
    assert.equal(result.label, 'Бюджет подходит');
    assert.equal(result.requiresReview, false);
    assert.equal(result.allowed, true);
  }
});

test('lower-side overlap and enclosing intervals are partial, not fully fitting', () => {
  for (const [min, max] of [[50_000, 200_000], [0, 2_000_000]]) {
    assert.equal(assessBudget({ budgetMin: min, budgetMax: max }, company).status, 'partial');
  }
});

test('touching a boundary is an intersection requiring review for a wider range', () => {
  for (const [min, max, overlap] of [[0, 100_000, 100_000], [1_000_000, 2_000_000, 1_000_000]]) {
    const result = assessBudget({ budgetMin: min, budgetMax: max }, company);
    assert.equal(result.status, 'partial');
    assert.deepEqual(result.overlap, { min: overlap, max: overlap });
  }
});

test('disjoint intervals on either side are rejected', () => {
  for (const [min, max] of [[0, 99_999], [1_000_001, 2_000_000]]) {
    const result = assessBudget({ budgetMin: min, budgetMax: max }, company);
    assert.equal(result.status, 'outside');
    assert.equal(result.label, 'Бюджет не подходит');
    assert.equal(result.allowed, false);
    assert.equal(result.overlap, null);
  }
});

test('explicit exact prices are inclusive at both boundaries and rejected outside', () => {
  for (const price of [100_000, 900_000, 1_000_000]) {
    assert.equal(assessBudget({ budgetPrice: price }, company).status, 'fits');
  }
  for (const price of [99_999, 1_000_001]) {
    assert.equal(assessBudget({ budgetPrice: price }, company).status, 'outside');
  }
  assert.equal(assessBudget({ budgetMin: 900_000, budgetMax: 900_000 }, company).status, 'fits');
});

test('absent, null, incomplete and invalid prices remain unknown without invented bounds', () => {
  for (const input of [
    {}, { budgetMin: null, budgetMax: null }, { budgetMin: 900_000 }, { budgetMax: 900_000 },
    { budgetPrice: NaN }, { budgetPrice: Infinity }, { budgetPrice: -1 },
    { budgetMin: 200_000, budgetMax: 100_000 },
  ]) {
    assert.equal(readBudget(input), null);
    const result = assessBudget(input, company);
    assert.equal(result.status, 'unknown');
    assert.equal(result.label, 'Бюджет неизвестен');
    assert.equal(result.requiresReview, true);
    assert.equal(result.overlap, null);
  }
});

test('zero is an explicit price, never a fallback for unknown cost', () => {
  assert.deepEqual(readBudget({ budgetPrice: 0 }), { min: 0, max: 0 });
  assert.equal(assessBudget({ budgetPrice: 0 }, company).status, 'outside');
  assert.equal(assessBudget({}, company).status, 'unknown');
});

test('an invalid company budget fails closed even with unknown procurement cost', () => {
  for (const profile of [{ minBudgetRub: -1, maxBudgetRub: 10 }, { minBudgetRub: 10, maxBudgetRub: 1 }, { minBudgetRub: 0, maxBudgetRub: NaN }]) {
    assert.equal(assessBudget({}, profile).allowed, false);
  }
});

test('budget table filters handle ranges, exact prices and unknown prices consistently', () => {
  const range = { budgetMin: 850_000, budgetMax: 1_450_000 };
  assert.equal(matchesBudgetFilter(range, 100_000, 1_000_000), true);
  assert.equal(matchesBudgetFilter(range, 1_500_000), false);
  assert.equal(matchesBudgetFilter({ budgetPrice: 900_000 }, 900_000, 900_000), true);
  assert.equal(matchesBudgetFilter({ budgetPrice: 900_000 }, undefined, 800_000), false);
  assert.equal(matchesBudgetFilter({}), true);
  assert.equal(matchesBudgetFilter({}, 100_000, 1_000_000), false);
  assert.equal(matchesBudgetFilter(range, 1_000_000, 100_000), false);
});
