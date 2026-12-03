import { createTestAccount } from './test-client.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Requires the managed API workflow. Only creates clearly fictional records
// through the API in a newly issued account workspace; never deletes data.
test('CSV upsert is persistent and atomic, preserving state, identity and provenance', async () => {
  const account = await createTestAccount();
  const otherAccount = await createTestAccount();
  const request = async (path: string, method = 'GET', body?: unknown) => {
    const response = await account.request(`dealpilot/${path}`, method, body);
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  };
  const initial = await request('workspace');
  assert.equal(initial.profile, null);
  const profile = { companyName: 'ТЕСТ — CSV integration', industry: 'Мебель и оснащение', homeRegion: 'Москва', targetRegions: ['Московская область', 'Санкт-Петербург'], productsServices: 'мебель', keywords: 'мебель', minBudgetRub: 100000, maxBudgetRub: 1000000, exclusionKeywords: '' };
  await request('profile', 'PUT', profile);
  const csv = readFileSync(new URL('../../dealpilot-ai/public/csv/dealpilot-import-test-three.csv', import.meta.url), 'utf8');
  let result = await request('imported/import', 'POST', { csv, isTest: true });
  assert.equal(result.imported, 3);
  assert.equal(result.updated, 0);
  assert.deepEqual(result.issues, []);
  const before = (await request('imported')).opportunities;
  assert.equal(before.length, 3);
  const first = before.find((r: any) => r.procurementNumber === 'TEST-IMPORT-001');
  assert.equal(first.publicationDate, null);
  assert.equal(first.sourceUrl, 'https://example.invalid/import/TEST-IMPORT-001?version=1#details');
  await request(`imported/${first.id}/state`, 'PUT', { favorite: true, status: 'Готовлю предложение' });
  const changedCsv = csv.replace(';450000;', ';475000;').replace('офисной мебели (', 'офисной мебели — обновление (').replace('?version=1#details', '?version=2#original');
  result = await request('imported/import', 'POST', { csv: changedCsv, isTest: true });
  assert.equal(result.imported, 0);
  assert.equal(result.updated, 3);
  assert.equal(result.duplicates, 0);
  const after = (await request('imported')).opportunities;
  assert.equal(after.length, 3);
  const updated = after.find((r: any) => r.id === first.id);
  assert.equal(updated.price, 475000);
  assert.ok(updated.title.includes('обновление'));
  assert.equal(updated.sourceUrl, 'https://example.invalid/import/TEST-IMPORT-001?version=2#original');
  assert.equal(updated.favorite, true);
  assert.equal(updated.status, 'Готовлю предложение');
  assert.equal(updated.importedAt, first.importedAt);
  assert.ok(after.every((r: any) => r.isTest));
  const invalid = changedCsv.replace(';475000;', ';-1;').replace(';2026-12-05;', ';2026-02-30;');
  result = await request('imported/import', 'POST', { csv: invalid, isTest: true });
  assert.equal(result.imported, 0);
  assert.equal(result.updated, 0);
  assert.equal(result.issues.filter((i: any) => i.kind === 'error').length, 2);
  assert.deepEqual((await request('imported')).opportunities, after);
  const concurrent = await Promise.all([1, 2].map(() => request('imported/import', 'POST', { csv: changedCsv, isTest: true })));
  assert.ok(concurrent.every((r) => r.imported === 0 && r.updated === 3));
  const concurrentlyUpdated = (await request('imported')).opportunities;
  // Last CSV receipt changes on reimport; every procurement field and user state stays intact.
  const withoutReceipt = (rows: any[]) => rows.map(({ receivedAt: _receivedAt, ...row }) => row);
  assert.deepEqual(withoutReceipt(concurrentlyUpdated), withoutReceipt(after));
  assert.ok(concurrentlyUpdated.every((r: any) => r.receivedAt >= after.find((old: any) => old.id === r.id).receivedAt));
  assert.equal((await request('workspace')).profile.companyName, profile.companyName);
  // A test record on a syntactically public domain must not become real.
  const publicTest = csv.trim().split('\n').slice(0, 2).join('\n').replace('TEST-IMPORT-001', '0000000000000000000').replaceAll('example.invalid', 'zakupki.gov.ru');
  assert.equal((await request('imported/import', 'POST', { csv: publicTest, isTest: true })).imported, 1);
  const asReal = await request('imported/import', 'POST', { csv: publicTest, isTest: false });
  assert.equal(asReal.imported, 0);
  assert.equal(asReal.updated, 0);
  assert.ok(asReal.issues.some((i: any) => i.kind === 'error'));
  assert.ok(asReal.issues.some((i: any) => i.field === 'источник данных'));
  assert.ok((await request('imported')).opportunities.every((r: any) => r.isTest));
});
