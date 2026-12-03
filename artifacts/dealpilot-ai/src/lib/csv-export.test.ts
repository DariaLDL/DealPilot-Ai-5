import test from 'node:test';
import assert from 'node:assert/strict';
import { exportCsv } from './csv-export.ts';
test('CSV exports retain UTF-8, original links, quoting, newlines and unknown values', () => {
  const result = exportCsv(['описание', 'ссылка'], [['Мебель; "шкаф"\nТЕСТ', 'https://example.invalid/?v=1#original'], [null, undefined]]);
  assert.ok(result.startsWith('\uFEFF'));
  assert.ok(result.includes('"Мебель; ""шкаф""\nТЕСТ"'));
  assert.ok(result.includes('https://example.invalid/?v=1#original'));
  assert.ok(result.endsWith('"";""'));
});
test('formula-looking user-controlled values cannot execute on spreadsheet open', () => {
  for (const value of ['=1+1', '+CMD', '-1', '@SUM(1)', ' \t=1']) assert.ok(exportCsv(['поле'], [[value]]).includes(`"'${value}"`));
});
