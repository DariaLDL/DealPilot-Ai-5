import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildComparisonPdfDefinition, createComparisonPdfBlob, type ComparisonPdfRow } from './comparison-pdf.ts';

const reportRows: ComparisonPdfRow[] = [
  {
    title: 'Поставка офисной мебели',
    buyer: 'Городской центр закупок',
    price: '1 200 000 ₽',
    deadline: '15.11.2026',
    score: '82%',
    risk: 'Средний',
    potentialProfit: '145 000 ₽',
    profitability: '12,1%',
  },
  {
    title: 'Поставка серверного оборудования',
    buyer: 'Муниципальный заказчик',
    price: 'Нет данных',
    deadline: 'Нет данных',
    score: 'Не подходит',
    risk: 'Неизвестно — требуется проверка',
    potentialProfit: 'Нет данных',
    profitability: 'Нет данных',
  },
];

test('comparison report definition includes every requested field and preserves missing values', () => {
  const definition = buildComparisonPdfDefinition(
    reportRows,
    'По заполненным данным наиболее привлекательна поставка офисной мебели.',
    new Date('2026-10-27T12:00:00Z'),
  );
  const serialized = JSON.stringify(definition);
  for (const expected of [
    'Сравнение закупок',
    'Название закупки',
    'Поставка офисной мебели',
    'Городской центр закупок',
    '1 200 000 ₽',
    '15.11.2026',
    '82%',
    'Средний',
    '145 000 ₽',
    '12,1%',
    'Нет данных',
    'Итоговая рекомендация',
  ]) {
    assert.ok(serialized.includes(expected), `PDF definition should include ${expected}`);
  }
});

test('generated comparison PDF is valid and its extracted text retains Russian content', async (context) => {
  const definition = buildComparisonPdfDefinition(
    reportRows,
    'По заполненным данным наиболее привлекательна поставка офисной мебели.',
    new Date('2026-10-27T12:00:00Z'),
  );
  const blob = await createComparisonPdfBlob(definition);
  assert.equal(blob.type, 'application/pdf');
  const pdfBytes = Buffer.from(await blob.arrayBuffer());
  assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(pdfBytes.length > 5_000, 'PDF should contain embedded fonts and report content');

  const directory = mkdtempSync(join(tmpdir(), 'dealpilot-comparison-pdf-'));
  const filename = join(directory, 'comparison.pdf');
  try {
    writeFileSync(filename, pdfBytes);
    let extracted = '';
    try {
      extracted = execFileSync('pdftotext', ['-layout', filename, '-'], { encoding: 'utf8' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        context.skip('pdftotext is not installed; PDF signature and report data are still verified');
        return;
      }
      throw error;
    }
    for (const expected of [
      'Сравнение закупок',
      'Название закупки',
      'Поставка офисной мебели',
      'Городской центр закупок',
      '1 200 000 ₽',
      '15.11.2026',
      'Средний',
      '145 000 ₽',
      '12,1%',
      'Нет данных',
      'Итоговая рекомендация',
    ]) {
      assert.ok(extracted.includes(expected), `PDF text should include ${expected}; extracted: ${extracted}`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
