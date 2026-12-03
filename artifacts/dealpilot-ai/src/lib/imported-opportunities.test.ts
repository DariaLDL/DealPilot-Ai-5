import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ImportedProcurement } from '@workspace/api-client-react';
import { toImportedOpportunity } from './imported-opportunities.ts';
import { scoreOpportunity } from './scoring.ts';
import { industries } from '../data/opportunities.ts';
import { CSV_INDUSTRIES, parseProcurementCsv } from '@workspace/api-zod/csv';

const item: ImportedProcurement = {
  id: '00000000-0000-4000-8000-000000000001', title: 'ТЕСТ — поставка офисной мебели',
  buyer: 'ТЕСТ — условный заказчик', region: 'Москва', price: 900000,
  publicationDate: '2026-10-01', deadline: '2026-12-01', procurementNumber: 'TEST-ONLY-001',
  sourceUrl: 'https://example.invalid/test', sourceKey: 'example.invalid',
  description: 'ТЕСТ — офисная мебель и шкафы', industry: 'Мебель и оснащение',
  isTest: true, favorite: false, status: 'Новая', platform: '', importedAt: '2026-10-11T00:00:00Z',
};
const profile = {
  companyName: 'ТЕСТ — мебель', industry: 'Мебель и оснащение', homeRegion: 'Москва',
  targetRegions: ['Санкт-Петербург'], productsServices: 'офисная мебель', keywords: 'мебель',
  minBudgetRub: 100000, maxBudgetRub: 1000000, exclusionKeywords: '',
};

test('CSV categories match the existing company/profile categories', () => assert.deepEqual(CSV_INDUSTRIES, industries));
test('explicit imported furniture uses unchanged scoring and Russian word forms', () => {
  const scored = scoreOpportunity(toImportedOpportunity(item), profile);
  assert.equal(scored.suitable, true);
  assert.equal(scored.total, 100);
  assert.equal(scored.budget.status, 'fits');
});
test('unknown CSV price stays unknown and requires review, no invented range', () => {
  const opportunity = toImportedOpportunity({ ...item, price: null });
  assert.equal(opportunity.budgetPrice, null);
  assert.equal(opportunity.budgetMin, undefined);
  assert.equal(opportunity.budgetMax, undefined);
  assert.equal(scoreOpportunity(opportunity, profile).budget.status, 'unknown');
});

test('foreign currency is not compared numerically to RUB company budget', () => {
  const original = { ...item, currency: 'USD', price: 450000 };
  const opportunity = toImportedOpportunity(original);
  assert.equal(opportunity.budgetPrice, null);
  const score = scoreOpportunity(opportunity, profile);
  assert.equal(score.budget.status, 'unknown');
  assert.equal(score.budget.requiresReview, true);
  assert.equal(original.price, 450000);
});
test('IT CSV entries remain rejected for furniture companies', () => {
  const scored = scoreOpportunity(toImportedOpportunity({ ...item, industry: 'ИТ и телеком', title: 'ТЕСТ — поставка серверов', description: 'ТЕСТ — серверное оборудование' }), profile);
  assert.equal(scored.suitable, false);
  assert.equal(scored.total, null);
});
test('imported exclusions, regions and exact prices retain hard gates', () => {
  assert.equal(scoreOpportunity(toImportedOpportunity({ ...item, price: 1000001 }), profile).budget.status, 'outside');
  assert.equal(scoreOpportunity(toImportedOpportunity({ ...item, region: 'Новосибирская область' }), profile).suitable, false);
  assert.equal(scoreOpportunity(toImportedOpportunity(item), { ...profile, exclusionKeywords: 'шкафы' }).suitable, false);
});

test('downloadable five-record CSV scores furniture only for a furniture profile', () => {
  const csv = readFileSync(new URL('../../public/csv/dealpilot-test-five.csv', import.meta.url), 'utf8');
  const parsed = parseProcurementCsv(csv, { isTest: true });
  assert.deepEqual(parsed.issues, []);
  assert.equal(parsed.rows.length, 5);
  const furnitureProfile = { ...profile, productsServices: 'мебель', keywords: 'мебель', targetRegions: ['Санкт-Петербург', 'Московская область'] };
  const scores = parsed.rows.map((row) => scoreOpportunity(toImportedOpportunity({ ...item, ...row }), furnitureProfile));
  assert.deepEqual(scores.map((score) => score.suitable), [true, true, true, false, false]);
  assert.deepEqual(scores.map((score) => score.total), [100, 100, 100, null, null]);
  assert.ok(scores.every((score) => score.hardConstraintsPassed && score.budget.status === 'fits'));
  assert.ok(scores.slice(3).every((score) => score.criteria.some((c) => c.id === 'industry' && !c.passed) && score.criteria.some((c) => c.id === 'products' && !c.passed)));
  assert.equal(scoreOpportunity(toImportedOpportunity({ ...item, ...parsed.rows[1]! }), { ...furnitureProfile, targetRegions: [] }).suitable, false);
  assert.equal(scoreOpportunity(toImportedOpportunity({ ...item, ...parsed.rows[1]! }), { ...furnitureProfile, maxBudgetRub: 800000 }).suitable, false);
});
