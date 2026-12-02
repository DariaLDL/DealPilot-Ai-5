import { parseProcurementCsv } from '@workspace/api-zod/csv';

export const TEST_CSV_FILENAME = 'dealpilot-import-test-three.csv';
export const FIVE_TEST_CSV_FILENAME = 'dealpilot-test-five.csv';
type TestCsvFilename = typeof TEST_CSV_FILENAME | typeof FIVE_TEST_CSV_FILENAME;

/** Fetch the existing static file without navigating the preview iframe. */
export async function fetchTestCsv(basePath: string, currentPageUrl: string, filename: TestCsvFilename = TEST_CSV_FILENAME): Promise<Blob> {
  const page = new URL(currentPageUrl);
  // Resolve against the app's URL, not document.baseURI or the parent editor.
  const url = new URL(`${basePath}csv/${filename}`, page);
  if (url.origin !== page.origin) throw new Error('Тестовый CSV должен загружаться с адреса приложения.');
  const response = await fetch(url.href, {
    redirect: 'error', credentials: 'same-origin', cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Не удалось скачать тестовый CSV (HTTP ${response.status}).`);
  if (!/^text\/csv(?:;|$)/i.test(response.headers.get('content-type') ?? '')) {
    throw new Error('Сервер вернул не CSV-файл. Переход на другой сайт не выполнялся.');
  }
  const csv = await response.text();
  const preview = parseProcurementCsv(csv, { isTest: true });
  const expectedRows = filename === FIVE_TEST_CSV_FILENAME ? 5 : 3;
  if (preview.issues.length || preview.totalRows !== expectedRows || preview.rows.length !== expectedRows) {
    throw new Error(`Тестовый CSV повреждён: ожидаются ${expectedRows} корректные тестовые закупки.`);
  }
  return new Blob([csv], { type: 'text/csv;charset=utf-8' });
}

export function saveTestCsv(blob: Blob, filename: TestCsvFilename = TEST_CSV_FILENAME): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.hidden = true;
  link.addEventListener('click', (event) => event.stopPropagation());
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Keep the object URL alive long enough for the browser download to start.
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  }
}
