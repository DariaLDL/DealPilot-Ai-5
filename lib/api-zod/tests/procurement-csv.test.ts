import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseProcurementCsv, parseCsvDate, parseCsvMoney, parseSourceUrl, CSV_HEADERS, CSV_IMPORT_HEADERS } from '../src/procurement-csv.ts';

const fixture = readFileSync(new URL('../../../artifacts/dealpilot-ai/public/csv/dealpilot-test-only.csv', import.meta.url), 'utf8');
const options = { isTest: true };
const fiveFixture = readFileSync(new URL('../../../artifacts/dealpilot-ai/public/csv/dealpilot-test-five.csv', import.meta.url), 'utf8');
const modernFixture = readFileSync(new URL('../../../artifacts/dealpilot-ai/public/csv/dealpilot-import-test-three.csv', import.meta.url), 'utf8');
const header = CSV_HEADERS.join(';') + ';категория\n';
const line = 'ТЕСТ — офисная мебель;ТЕСТ — заказчик;Москва;900000;2026-10-01;2026-12-01;TEST-001;https://example.invalid/a;Офисная мебель;Мебель и оснащение';

test('the explicitly fictional sample has 3 valid rows and one unknown price', () => {
  const parsed = parseProcurementCsv(fixture, options);
  assert.equal(parsed.rows.length, 3);
  assert.deepEqual(parsed.issues, []);
  assert.equal(parsed.rows[2]?.price, null);
  assert.ok(parsed.rows.every((row) => row.title.startsWith('ТЕСТ')));
});

test('test sample cannot be imported as real data', () => {
  const parsed = parseProcurementCsv(fixture, { isTest: false });
  assert.equal(parsed.rows.length, 0);
  assert.equal(parsed.issues.filter((item) => item.field === 'ссылка').length, 3);
});

test('existing CSV samples stay importable only as test data even with an official-looking source', () => {
  for (const csv of [fiveFixture, modernFixture]) {
    const valid = parseProcurementCsv(csv, { isTest: true });
    assert.deepEqual(valid.issues, []);
    // Reuse existing fictional rows; only alter the link/number for this rejection check.
    const disguised = csv.replaceAll('example.invalid', 'zakupki.gov.ru')
      .replace(/TEST-(?:FIVE|IMPORT)-\d{3}/g, (number) => number.slice(-3).padStart(19, '0'));
    const rejected = parseProcurementCsv(disguised, { isTest: false });
    assert.equal(rejected.rows.length, 0);
    assert.equal(rejected.issues.filter((i) => i.field === 'источник данных' && i.kind === 'error').length, valid.rows.length);
    assert.deepEqual(parseProcurementCsv(disguised, { isTest: true }).issues, []);
  }
});

test('TEST procurement-number prefix cannot be promoted by removing other fictional markers', () => {
  const parsed = parseProcurementCsv(header + line
    .replace('ТЕСТ — офисная мебель', 'офисная мебель')
    .replace('ТЕСТ — заказчик', 'заказчик')
    .replace('https://example.invalid/a', 'https://supplier.example.ru/a'), { isTest: false });
  assert.equal(parsed.rows.length, 0);
  assert.ok(parsed.issues.some((i) => i.field === 'источник данных'));
});

test('five-record download uses exact headers, explicit categories and fictional provenance', () => {
  assert.deepEqual(fiveFixture.split('\n')[0]?.split(';'), [...CSV_HEADERS, 'категория']);
  const parsed = parseProcurementCsv(fiveFixture, options);
  assert.deepEqual(parsed.issues, []);
  assert.equal(parsed.totalRows, 5);
  assert.equal(parsed.rows.length, 5);
  assert.equal(parsed.duplicates, 0);
  assert.deepEqual(parsed.rows.map((r) => r.industry), ['Мебель и оснащение', 'Мебель и оснащение', 'Мебель и оснащение', 'ИТ и телеком', 'Медицина']);
  assert.equal(new Set(parsed.rows.map((r) => r.price)).size, 5);
  assert.equal(new Set(parsed.rows.map((r) => r.region)).size, 3);
  assert.equal(new Set(parsed.rows.map((r) => r.deadline)).size, 5);
  assert.equal(new Set(parsed.rows.map((r) => r.procurementNumber)).size, 5);
  assert.ok(parsed.rows.every((r) => r.title.startsWith('ТЕСТ') && r.title.includes('вымышленная') && r.buyer.includes('вымышлен') && r.description.includes('Все данные вымышленные') && r.sourceKey === 'example.invalid'));
  const real = parseProcurementCsv(fiveFixture, { isTest: false });
  assert.equal(real.rows.length, 0);
  assert.equal(real.issues.filter((i) => i.kind === 'error' && i.field === 'ссылка').length, 5);
});

test('missing headers and mandatory fields have row errors', () => {
  assert.ok(parseProcurementCsv('название;цена\nНазвание;100', options).issues.some((i) => i.field === 'заголовок'));
  const parsed = parseProcurementCsv(header + line.replace('ТЕСТ — офисная мебель;', ';'), options);
  assert.ok(parsed.issues.some((i) => i.row === 2 && i.field === 'название'));
});

test('valid UTF-8 BOM, CRLF, quoted separators, newlines and escaped quotes are supported', () => {
  const csv = '\uFEFF' + header.replace(/\n/g, '\r\n') + line.replace('Офисная мебель;', '"Офисная; мебель\nи ""шкафы""";');
  const parsed = parseProcurementCsv(csv, options);
  assert.deepEqual(parsed.issues, []);
  assert.equal(parsed.rows[0]?.description, 'Офисная; мебель\nи "шкафы"');
});

test('comma-delimited CSV and decimal comma amounts work when properly quoted', () => {
  const csv = CSV_HEADERS.join(',') + ',категория\n' + line.split(';').map((value, index) => index === 3 ? '"900000,25"' : value).join(',');
  assert.equal(parseProcurementCsv(csv, options).rows[0]?.price, 900000.25);
});

test('duplicate identity ignores URL path, query, www and number casing/whitespace', () => {
  const first = line.replace('https://example.invalid/a', 'https://www.example.invalid/path?x=1');
  const second = line.replace('TEST-001', ' test-001 ').replace('https://example.invalid/a', 'https://example.invalid/other?x=2');
  const result = parseProcurementCsv(header + first + '\n' + second, options);
  assert.equal(result.rows.length, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.issues[0]?.kind, 'duplicate');
});

test('same number from a different source is not a duplicate', () => {
  const result = parseProcurementCsv(header + line + '\n' + line.replace('example.invalid', 'other.invalid'), options);
  assert.equal(result.rows.length, 2);
});

test('invalid sums never become zero, exponent, negative or guessed price', () => {
  for (const amount of ['-1', '1e6', 'рубли', '100.123', 'Infinity', '0x10']) assert.equal(parseCsvMoney(amount), undefined);
  assert.equal(parseCsvMoney(''), null);
  assert.equal(parseCsvMoney('0'), 0);
  assert.equal(parseCsvMoney('1 000 000,25'), 1000000.25);
  assert.ok(parseProcurementCsv(header + line.replace(';900000;', ';-1;'), options).issues.some((i) => i.field === 'цена'));
});

test('calendar dates, leap years and deadline order are validated without timezone shifts', () => {
  assert.equal(parseCsvDate('29.02.2024'), '2024-02-29');
  assert.equal(parseCsvDate('2026-02-29'), null);
  assert.equal(parseCsvDate('2026-02-30'), null);
  assert.ok(parseProcurementCsv(header + line.replace('2026-12-01', '2026-09-30'), options).issues.some((i) => i.field === 'дедлайн'));
});

test('links reject scripts, credentials, local addresses and non-HTTPS URLs', () => {
  for (const url of ['javascript:alert(1)', 'http://zakupki.gov.ru/a', 'https://u:p@zakupki.gov.ru', 'https://localhost/a', 'https://127.0.0.1/a', 'https://[::1]/a']) {
    assert.equal(parseSourceUrl(url, false), null);
  }
  assert.equal(parseSourceUrl('https://zakupki.gov.ru/a', false)?.key, 'zakupki.gov.ru');
});

test('category is explicitly selected, never inferred from the company or text', () => {
  const noCategory = CSV_HEADERS.join(';') + '\n' + line.split(';').slice(0, -1).join(';');
  assert.ok(parseProcurementCsv(noCategory, options).issues.some((i) => i.field === 'категория'));
  assert.equal(parseProcurementCsv(noCategory, { ...options, defaultIndustry: 'Мебель и оснащение' }).rows.length, 1);
});

test('bad quotes, duplicate header, malformed encoding and oversized CSV fail clearly', () => {
  assert.ok(parseProcurementCsv(header + '"Незакрытая', options).issues.some((i) => /кавычка/.test(i.message)));
  assert.ok(parseProcurementCsv(header.replace('заказчик', 'название') + line, options).issues.length);
  assert.ok(parseProcurementCsv('\uFFFD', options).issues.some((i) => i.field === 'кодировка'));
  assert.ok(parseProcurementCsv(header + line + '\u0000', options).issues.some((i) => i.field === 'файл'));
  assert.ok(parseProcurementCsv('x'.repeat(1048577), options).issues.some((i) => i.field === 'файл'));
});

test('mixed valid and invalid file reports the bad row for atomic server rejection', () => {
  const parsed = parseProcurementCsv(header + line + '\n' + line.replace('TEST-001', 'TEST-002').replace(';900000;', ';wrong;'), options);
  assert.equal(parsed.rows.length, 1);
  assert.ok(parsed.issues.some((i) => i.kind === 'error' && i.row === 3));
});

test('new procurement format imports three fictional rows without inventing publication dates', () => {
  assert.deepEqual(modernFixture.split('\n')[0]?.split(';'), [...CSV_IMPORT_HEADERS, 'категория']);
  const parsed = parseProcurementCsv(modernFixture, options);
  assert.deepEqual(parsed.issues, []);
  assert.equal(parsed.rows.length, 3);
  assert.ok(parsed.rows.every((r) => r.publicationDate === null && r.platform === 'ТЕСТ — вымышленная площадка' && r.description.startsWith('Все данные вымышленные')));
  assert.equal(parsed.rows[0]?.sourceUrl, 'https://example.invalid/import/TEST-IMPORT-001?version=1#details');
  assert.equal(parsed.rows[0]?.sourceKey, 'example.invalid');
  assert.equal(parseProcurementCsv(modernFixture, { isTest: false }).rows.length, 0);
});

test('exact nine-column format accepts explicit file category and validates platform', () => {
  const csv = modernFixture.trim().split('\n').map((line) => line.split(';').slice(0, -1).join(';')).join('\n');
  assert.equal(parseProcurementCsv(csv, { ...options, defaultIndustry: 'Мебель и оснащение' }).rows.length, 3);
  assert.ok(parseProcurementCsv(csv, options).issues.some((i) => i.field === 'категория'));
  const missingPlatform = modernFixture.replace(';ТЕСТ — вымышленная площадка;', ';;');
  assert.ok(parseProcurementCsv(missingPlatform, options).issues.some((i) => i.row === 2 && i.field === 'площадка'));
});

test('new headers retain row-specific errors for numbers, calendar dates, links and missing fields', () => {
  for (const [old, bad, field] of [
    [';450000;', ';-1;', 'цена'],
    [';2026-11-15;', ';2026-02-30;', 'дедлайн'],
    ['https://example.invalid/import/TEST-IMPORT-001?version=1#details', 'javascript:alert(1)', 'ссылка'],
    ['TEST-IMPORT-001;', ';', 'номер закупки'],
  ]) assert.ok(parseProcurementCsv(modernFixture.replace(old, bad), options).issues.some((i) => i.row === 2 && i.field === field));
});
