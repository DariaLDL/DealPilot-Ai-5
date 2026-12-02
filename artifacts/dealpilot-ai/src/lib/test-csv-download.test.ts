import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchTestCsv, TEST_CSV_FILENAME, FIVE_TEST_CSV_FILENAME } from './test-csv-download.ts';

const csv = readFileSync(new URL('../../public/csv/dealpilot-import-test-three.csv', import.meta.url), 'utf8');
const fiveCsv = readFileSync(new URL('../../public/csv/dealpilot-test-five.csv', import.meta.url), 'utf8');

test('five-record download returns the existing file unchanged with same-origin redirect protection', async (t) => {
  let requested = '';
  let options: RequestInit | undefined;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    requested = url; options = init;
    return new Response(fiveCsv, { headers: { 'content-type': 'text/csv; charset=utf-8' } });
  });
  const blob = await fetchTestCsv('/dealpilot/', 'https://app.replit.dev/dealpilot/import', FIVE_TEST_CSV_FILENAME);
  assert.equal(requested, 'https://app.replit.dev/dealpilot/csv/dealpilot-test-five.csv');
  assert.equal(options?.redirect, 'error');
  assert.equal(await blob.text(), fiveCsv);
});

test('five-record download rejects the three-record file', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(csv, { headers: { 'content-type': 'text/csv' } }));
  await assert.rejects(fetchTestCsv('/', 'https://app.replit.dev/import', FIVE_TEST_CSV_FILENAME), /5 корректные/);
});

test('test CSV download fetches the actual same-origin static file and disables redirects', async (t) => {
  let requested = '';
  let options: RequestInit | undefined;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    requested = url; options = init;
    return new Response(csv, { headers: { 'content-type': 'text/csv' } });
  });
  const blob = await fetchTestCsv('/', 'https://app.replit.dev/import');
  assert.equal(requested, `https://app.replit.dev/csv/${TEST_CSV_FILENAME}`);
  assert.equal(options?.redirect, 'error');
  assert.equal(options?.credentials, 'same-origin');
  assert.equal(await blob.text(), csv);
  assert.equal(blob.type, 'text/csv;charset=utf-8');
});

test('download honors an artifact base path rather than navigating the parent editor', async (t) => {
  let requested = '';
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requested = url;
    return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8' } });
  });
  await fetchTestCsv('/dealpilot/', 'https://app.replit.dev/dealpilot/import');
  assert.equal(requested, 'https://app.replit.dev/dealpilot/csv/dealpilot-import-test-three.csv');
  await assert.rejects(fetchTestCsv('https://replit.com/', 'https://app.replit.dev/import'), /адреса приложения/);
});

test('HTML error pages and non-three-record files are rejected instead of downloaded', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>Editor</html>', { headers: { 'content-type': 'text/html' } }));
  await assert.rejects(fetchTestCsv('/', 'https://app.replit.dev/import'), /не CSV-файл/);
  t.mock.method(globalThis, 'fetch', async () => new Response(csv.trim().split('\n').slice(0, 3).join('\n'), { headers: { 'content-type': 'text/csv' } }));
  await assert.rejects(fetchTestCsv('/', 'https://app.replit.dev/import'), /3 корректные/);
});

test('HTTP failure is explicit and no navigation fallback is used', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('Not found', { status: 404 }));
  await assert.rejects(fetchTestCsv('/', 'https://app.replit.dev/import'), /HTTP 404/);
});
