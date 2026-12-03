import { createTestAccount } from './test-client.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CSV_REAL_HEADERS } from '@workspace/api-zod/csv';

test('extended import and persistent audit never assert verified status or reset user state', async () => {
  const account = await createTestAccount();
  const otherAccount = await createTestAccount();
  const request = async (path: string, method = 'GET', body?: unknown) => {
    const response = await account.request(`dealpilot/${path}`, method, body);
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  };
  await request('workspace');
  const old = readFileSync(new URL('../../dealpilot-ai/public/csv/dealpilot-import-test-three.csv', import.meta.url), 'utf8');
  const lines = old.trim().split('\n').slice(1).map((line) => line.split(';'));
  const csv = CSV_REAL_HEADERS.join(';') + '\n' + lines.map((r, index) =>
    [r[0], r[1], r[2], r[5], r[3], index === 1 ? 'USD' : 'RUB', '2026-10-01', r[4], r[9], r[8], r[6], r[7]].join(';')).join('\n');
  const imported = await request('imported/import', 'POST', { csv, isTest: true, fileName: 'ТЕСТ-расширенный.csv' });
  assert.equal(imported.imported, 3);
  assert.ok(imported.issues.some((i: any) => i.kind === 'warning'));
  const before = (await request('imported')).opportunities;
  assert.equal(before.length, 3);
  assert.ok(before.every((r: any) => r.isTest && r.verificationStatus === 'unverified' && r.receivedAt && !r.sourceCheck.isEisDomain));
  const first = before.find((r: any) => r.procurementNumber === 'TEST-IMPORT-001');
  const usd = before.find((r: any) => r.procurementNumber === 'TEST-IMPORT-002');
  assert.equal(usd.price, 650000);
  assert.equal(usd.currency, 'USD');
  await request(`imported/${first.id}/state`, 'PUT', { favorite: true, status: 'Изучаю' });
  const repeated = await request('imported/import', 'POST', { csv: csv.replace(';450000;', ';475000;'), isTest: true, fileName: 'ТЕСТ-повтор.csv' });
  assert.equal(repeated.imported, 0); assert.equal(repeated.updated, 3);
  const after = (await request('imported')).opportunities;
  const updated = after.find((r: any) => r.id === first.id);
  assert.equal(after.length, 3);
  assert.equal(updated.favorite, true); assert.equal(updated.status, 'Изучаю');
  assert.equal(updated.importedAt, first.importedAt);
  assert.ok(updated.receivedAt >= first.receivedAt);
  assert.equal(updated.verificationStatus, 'unverified');
  const bad = await request('imported/import', 'POST', { csv: csv.replace(';450000;', ';-1;'), isTest: true, fileName: 'ТЕСТ-ошибка.csv' });
  assert.equal(bad.imported, 0);
  assert.ok(bad.issues.some((i: any) => i.kind === 'error'));
  assert.deepEqual((await request('imported')).opportunities, after);
  const logs = (await request('imported/logs')).logs;
  assert.equal(logs.length, 3);
  assert.equal(logs[0].fileName, 'ТЕСТ-ошибка.csv');
  assert.ok(logs[0].report.issues.some((i: any) => i.kind === 'error'));
  assert.ok(logs.every((r: any) => !('workspaceId' in r) && !('csv' in r)));
  // Existing fictional rows must not become real through a plausible official domain.
  const disguised = old.replaceAll('example.invalid', 'zakupki.gov.ru')
    .replace(/TEST-IMPORT-\d{3}/g, '0000000000000000000');
  const blocked = await request('imported/import', 'POST', { csv: disguised, isTest: false, fileName: 'ТЕСТ-защита-источника.csv' });
  assert.equal(blocked.imported, 0);
  assert.equal(blocked.updated, 0);
  assert.ok(blocked.issues.some((i: any) => i.field === 'источник данных' && i.kind === 'error'));
  const unchanged = (await request('imported')).opportunities;
  assert.deepEqual(unchanged, after);
  assert.equal(unchanged.filter((r: any) => !r.isTest).length, 0);
  const independent = await otherAccount.request('dealpilot/imported/logs');
  assert.equal((await independent.json()).logs.length, 0);
});
