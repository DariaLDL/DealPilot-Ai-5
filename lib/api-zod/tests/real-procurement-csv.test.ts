import test from 'node:test';
import assert from 'node:assert/strict';
import { CSV_REAL_HEADERS, parseProcurementCsv, inspectProcurementSource, parseSourceUrl } from '../src/procurement-csv.ts';

// These are algorithm fixtures only, never downloaded or imported as actual EIS notices.
const fields = ['TEST-STEP6-001', 'ТЕСТ — вымышленная мебель', 'ТЕСТ — вымышленный заказчик', 'Москва', '450000', 'RUB', '2026-10-01', '2026-11-15', 'Мебель и оснащение', 'Вымышленные данные. Офисная мебель.', 'ТЕСТ — площадка', 'https://example.invalid/step6/1'];
const csv = (changes: Record<number, string> = {}) => `${CSV_REAL_HEADERS.join(';')}\n${fields.map((v, i) => changes[i] ?? v).join(';')}`;
const parse = (changes: Record<number, string> = {}) => parseProcurementCsv(csv(changes), { isTest: true });

test('extended twelve-column format preserves all explicit values, original URL and currency', () => {
  const result = parse();
  assert.equal(result.rows.length, 1);
  assert.deepEqual(result.issues, []);
  assert.equal(result.rows[0]?.currency, 'RUB');
  assert.equal(result.rows[0]?.publicationDate, '2026-10-01');
  assert.equal(result.rows[0]?.sourceUrl, fields[11]);
  assert.equal(parseProcurementCsv(csv(), { isTest: false }).rows.length, 0);
});

test('foreign currencies retain original price and produce review warnings, not fabricated RUB amounts', () => {
  const result = parse({ 5: 'USD' });
  assert.equal(result.rows[0]?.currency, 'USD');
  assert.equal(result.rows[0]?.price, 450000);
  assert.equal(result.issues[0]?.kind, 'warning');
  assert.equal(parse({ 5: 'RUR' }).rows[0]?.currency, 'RUB');
  assert.ok(parse({ 5: 'ZZZ' }).issues.some((i) => i.field === 'валюта' && i.kind === 'error'));
  assert.ok(parse({ 5: '' }).issues.some((i) => i.field === 'валюта'));
});

test('category, dates, number and source are mandatory; price may remain unknown', () => {
  for (const index of [0, 1, 2, 3, 5, 6, 7, 8, 10, 11]) assert.equal(parse({ [index]: '' }).rows.length, 0);
  assert.equal(parse({ 4: '' }).rows[0]?.price, null);
  assert.equal(parse({ 4: '-100' }).rows.length, 0);
  assert.equal(parse({ 6: '2026-02-30' }).rows.length, 0);
  assert.equal(parse({ 7: '2026-09-30' }).rows.length, 0);
});

test('EIS domain and standard number shape never prove existence or current status', () => {
  const check = inspectProcurementSource('https://www.zakupki.gov.ru/test', '0000000000000000000');
  assert.equal(check.domain, 'zakupki.gov.ru');
  assert.equal(check.isEisDomain, true);
  assert.equal(check.numberFormatValid, true);
  assert.match(check.domainLabel, /не подтверждение/);
  assert.match(check.numberLabel, /существование не проверено/);
  assert.equal(inspectProcurementSource('https://zakupki.gov.ru.attacker.invalid/test', '0000000000000000000').isEisDomain, false);
  assert.equal(inspectProcurementSource('https://zakupki.gov.ru/test', 'ABC').numberFormatValid, false);
  assert.equal(parse({ 0: 'ABC', 11: 'https://zakupki.gov.ru/test' }).rows.length, 0);
  assert.equal(parse({ 0: '00000000000', 11: 'https://zakupki.gov.ru/test' }).rows.length, 1);
  assert.equal(parse({ 0: '=HYPERLINK(1)' }).rows.length, 0);
});

test('domain validation rejects malformed hostnames and canonicalizes DNS trailing dots', () => {
  assert.equal(parseSourceUrl('https://zakupki..gov.ru/a', false), null);
  assert.equal(parseSourceUrl('https://bad_host.example/a', true), null);
  assert.equal(parseSourceUrl('https://www.zakupki.gov.ru./a', false)?.key, 'zakupki.gov.ru');
});
