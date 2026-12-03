export const CSV_INDUSTRIES = ['Строительство', 'Мебель и оснащение', 'ИТ и телеком', 'Медицина', 'Энергетика', 'Одежда и текстиль', 'Образование', 'Промышленное оборудование', 'Клининг и услуги'].sort((a, b) => a.localeCompare(b, 'ru'));
export const CSV_HEADERS = ['название', 'заказчик', 'регион', 'цена', 'дата публикации', 'дедлайн', 'номер закупки', 'ссылка на официальный источник', 'описание'];
export const CSV_IMPORT_HEADERS = ['номер закупки', 'название', 'заказчик', 'НМЦК', 'дата окончания подачи заявок', 'регион', 'площадка', 'ссылка на источник', 'описание'];
export const CSV_REAL_HEADERS = ['номер закупки', 'наименование', 'заказчик', 'регион', 'НМЦК', 'валюта', 'дата публикации', 'дедлайн', 'категория', 'описание', 'площадка', 'ссылка на оригинальное извещение'];
export const CSV_CURRENCIES = ['RUB', 'USD', 'EUR', 'CNY', 'BYN', 'KZT', 'GBP', 'JPY', 'CHF', 'TRY', 'AED', 'INR', 'UZS', 'AMD', 'AZN', 'GEL'];
export type CsvIssue = { row: number; field: string; message: string; kind: 'error' | 'duplicate' | 'warning' };
export type ParsedProcurement = {
  row: number; title: string; buyer: string; region: string; price: number | null;
  publicationDate: string | null; platform: string; deadline: string; procurementNumber: string;
  sourceUrl: string; sourceKey: string; description: string; industry: string; currency: string;
};
export type CsvPreview = { rows: ParsedProcurement[]; issues: CsvIssue[]; duplicates: number; totalRows: number };
const aliases: Record<string, string> = {
  название: 'title', наименование: 'title', title: 'title', заказчик: 'buyer', buyer: 'buyer',
  регион: 'region', region: 'region', цена: 'price', нмцк: 'price', 'цена или нмцк': 'price', price: 'price',
  'дата публикации': 'publicationDate', publication_date: 'publicationDate',
  дедлайн: 'deadline', deadline: 'deadline', 'дата окончания подачи заявок': 'deadline', 'номер закупки': 'procurementNumber', procurement_number: 'procurementNumber',
  'ссылка на официальный источник': 'sourceUrl', 'ссылка на источник': 'sourceUrl', 'ссылка на оригинальное извещение': 'sourceUrl', ссылка: 'sourceUrl', source_url: 'sourceUrl',
  валюта: 'currency', currency: 'currency',
  площадка: 'platform', platform: 'platform',
  описание: 'description', description: 'description', категория: 'industry', отрасль: 'industry', industry: 'industry',
};
const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').trim().replace(/\s+/g, ' ');
const fieldLabel = (field: string) => CSV_HEADERS.find((header) => aliases[normalize(header)] === field) ?? CSV_IMPORT_HEADERS.find((header) => aliases[normalize(header)] === field) ?? field;

function csvRows(text: string): { line: number; cells: string[] }[] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [], value = '', quoted = false, closed = false, line = 1, start = 1;
  const field = () => { cells.push(value); value = ''; closed = false; };
  const row = () => {
    field();
    if (cells.some((cell) => cell.trim())) rows.push({ line: start, cells });
    if (rows.length > 1001) throw new Error('Не более 1000 строк закупок в одном файле.');
    cells = []; start = line + 1;
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else {
        value += char;
        if (char === '\n') line++;
      }
    } else if (char === delimiter) field();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row(); line++;
    } else if (char === '"') {
      if (value.trim() || closed) throw new Error(`Строка ${line}: кавычка внутри неэкранированного поля.`);
      value = ''; quoted = true;
    } else {
      if (closed && char?.trim()) throw new Error(`Строка ${line}: лишний символ после закрывающей кавычки.`);
      value += char;
    }
  }
  if (quoted) throw new Error(`Строка ${start}: незакрытая кавычка.`);
  if (value || cells.length) row();
  return rows;
}

export function parseCsvDate(value: string): string | null {
  const ru = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  const iso = ru ? `${ru[3]}-${ru[2]}-${ru[1]}` : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000')) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

export function parseCsvMoney(value: string): number | null | undefined {
  if (!value.trim()) return null;
  const compact = value.replace(/[\s\u00a0\u202f]/g, '');
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(compact)) return undefined;
  const result = Number(compact.replace(',', '.'));
  return Number.isFinite(result) && result <= Number.MAX_SAFE_INTEGER / 100 ? result : undefined;
}

export function parseSourceUrl(value: string, isTest: boolean): { url: string; key: string } | null {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (url.protocol !== 'https:' || url.username || url.password || !host.includes('.') ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(host) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':') || /(?:^|\.)(localhost|local|internal|lan)$/.test(host)) return null;
    const testHost = /(?:^|\.)(invalid|example|test)$/.test(host) || /^(?:.*\.)?example\.(?:com|org|net)$/.test(host);
    if (testHost && !isTest) return null;
    return { url: value, key: host };
  } catch { return null; }
}

export function inspectProcurementSource(sourceUrl: string, procurementNumber: string) {
  let domain = '';
  try { domain = new URL(sourceUrl).hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, ''); } catch { /* Invalid legacy data is not trusted. */ }
  const isEisDomain = domain === 'zakupki.gov.ru' || domain.endsWith('.zakupki.gov.ru');
  const numberFormatValid = isEisDomain
    ? /^(?:\d{19}|\d{11})$/.test(procurementNumber)
    : /^[\p{L}\p{N}][\p{L}\p{N}._/-]{0,99}$/u.test(procurementNumber);
  return {
    domain, isEisDomain, numberFormatValid,
    domainLabel: isEisDomain ? 'Домен ЕИС — не подтверждение извещения' : 'Внешний источник — подлинность не проверена',
    numberLabel: numberFormatValid ? 'Формат номера допустим — существование не проверено' : 'Формат номера требует проверки',
  };
}

export function parseProcurementCsv(csv: string, options: { isTest: boolean; defaultIndustry?: string }): CsvPreview {
  const result: CsvPreview = { rows: [], issues: [], duplicates: 0, totalRows: 0 };
  const error = (row: number, field: string, message: string) => result.issues.push({ row, field, message, kind: 'error' });
  if (new TextEncoder().encode(csv).length > 1048576) { error(0, 'файл', 'Размер файла не должен превышать 1 МБ.'); return result; }
  if (csv.includes('\uFFFD')) { error(0, 'кодировка', 'Нужен CSV в UTF-8. Обнаружены повреждённые символы.'); return result; }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(csv)) { error(0, 'файл', 'Обнаружены недопустимые управляющие символы.'); return result; }
  let raw: ReturnType<typeof csvRows>;
  try { raw = csvRows(csv.replace(/^\uFEFF/, '')); } catch (e) { error(0, 'CSV', e instanceof Error ? e.message : 'Ошибка CSV.'); return result; }
  const header = raw.shift();
  if (!header) { error(1, 'заголовок', 'Файл пуст. Нужна строка заголовков.'); return result; }
  const columns = header.cells.map((cell) => aliases[normalize(cell)] ?? '');
  header.cells.forEach((cell, index) => {
    if (!columns[index]) error(header.line, 'заголовок', `Неизвестный столбец «${cell}».`);
    else if (columns.indexOf(columns[index]!) !== index) error(header.line, 'заголовок', `Повторяющийся столбец «${cell}».`);
  });
  const extended = columns.includes('currency');
  const modern = header.cells.some((cell) => normalize(cell) === 'дата окончания подачи заявок' || normalize(cell) === 'площадка');
  for (const name of (extended ? CSV_REAL_HEADERS : modern ? CSV_IMPORT_HEADERS : CSV_HEADERS.filter((name) => name !== 'дата публикации'))) {
    if (!columns.includes(aliases[normalize(name)]!)) error(header.line, 'заголовок', `Отсутствует столбец «${name}».`);
  }
  if (result.issues.length) return result;
  result.totalRows = raw.length;
  if (!raw.length) { error(header.line, 'файл', 'Нет строк закупок.'); return result; }
  const seen = new Set<string>();
  for (const row of raw) {
    const before = result.issues.length;
    if (row.cells.length !== columns.length) { error(row.line, 'CSV', `Ожидается ${columns.length} столбцов, получено ${row.cells.length}.`); continue; }
    const values: Record<string, string> = {};
    columns.forEach((column, index) => { values[column] = row.cells[index]?.trim() ?? ''; });
    for (const field of ['title', 'buyer', 'region', 'deadline', 'procurementNumber', 'sourceUrl', ...(modern ? ['platform'] : []), ...(columns.includes('publicationDate') ? ['publicationDate'] : []), ...(extended ? ['currency', 'industry', 'platform'] : [])]) {
      if (!values[field]) error(row.line, fieldLabel(field), 'Обязательное поле не заполнено.');
    }
    for (const [field, length] of [['title', 500], ['buyer', 300], ['region', 120], ['platform', 300], ['procurementNumber', 100], ['sourceUrl', 2048], ['description', 10000]] as const) {
      if ((values[field]?.length ?? 0) > length) error(row.line, fieldLabel(field), `Не более ${length} символов.`);
    }
    const industry = CSV_INDUSTRIES.find((item) => normalize(item) === normalize(values.industry || options.defaultIndustry || ''));
    if (!industry) error(row.line, 'категория', 'Укажите поддерживаемую категорию в CSV или выберите категорию всего файла. Отрасль не угадывается.');
    const price = parseCsvMoney(values.price ?? '');
    if (price === undefined) error(row.line, 'цена', 'Нужна неотрицательная сумма, до двух знаков после запятой; либо пустое поле.');
    const currency = (values.currency ?? 'RUB').toUpperCase().replace(/^RUR$/, 'RUB');
    if (!CSV_CURRENCIES.includes(currency)) error(row.line, 'валюта', `Поддерживаются коды: ${CSV_CURRENCIES.join(', ')}. Пересчёт валют не выполняется.`);
    const publicationDate = parseCsvDate(values.publicationDate ?? '');
    const deadline = parseCsvDate(values.deadline ?? '');
    if (columns.includes('publicationDate') && !publicationDate) error(row.line, 'дата публикации', 'Нужна корректная дата ГГГГ-ММ-ДД или ДД.ММ.ГГГГ.');
    if (!deadline) error(row.line, 'дедлайн', 'Нужна корректная дата ГГГГ-ММ-ДД или ДД.ММ.ГГГГ.');
    if (publicationDate && deadline && deadline < publicationDate) error(row.line, 'дедлайн', 'Дедлайн не может быть раньше даты публикации.');
    const source = parseSourceUrl(values.sourceUrl ?? '', options.isTest);
    if (!source) error(row.line, 'ссылка', 'Нужна HTTPS-ссылка на внешний источник без логина/пароля. Тестовые домены разрешены только в тестовом режиме.');
    const procurementNumber = (values.procurementNumber ?? '').replace(/\s+/g, '').toUpperCase();
    // A public-looking link cannot turn explicitly fictional input into real data.
    const markedTest = /^TEST[-_/]/i.test(procurementNumber)
      || [values.title, values.buyer, values.platform].some((value) => /^(?:ТЕСТ|TEST)\s*[—–:]/iu.test(value ?? ''))
      || /(?:все\s+данные\s+вымышленные|вымышленные\s+данные|вымышленная\s+закупка)/iu.test(`${values.title ?? ''}\n${values.description ?? ''}`);
    if (markedTest && !options.isTest) error(row.line, 'источник данных', 'Строка явно помечена как тестовая или вымышленная. Включите тестовый режим; такая запись не может попасть в реальные закупки.');
    const sourceCheck = inspectProcurementSource(values.sourceUrl ?? '', procurementNumber);
    if (!sourceCheck.numberFormatValid && procurementNumber) error(row.line, 'номер закупки', sourceCheck.isEisDomain
      ? 'Для домена ЕИС ожидается 19 цифр (44-ФЗ) или 11 цифр (223-ФЗ). Это проверка формата, не существования извещения.'
      : 'Допустимы буквы, цифры и символы . _ / -. Номер не должен содержать другие знаки.');
    if (result.issues.length !== before || !source || !industry || !deadline || price === undefined) continue;
    const key = `${source.key}\0${procurementNumber}`;
    if (seen.has(key)) {
      result.duplicates++;
      result.issues.push({ row: row.line, field: 'номер закупки', kind: 'duplicate', message: 'Дубликат источника и номера внутри файла; строка пропущена.' });
      continue;
    }
    seen.add(key);
    if (currency !== 'RUB') result.issues.push({ row: row.line, field: 'валюта', kind: 'warning', message: 'Цена сохранится в исходной валюте. Сопоставление с рублёвым бюджетом недоступно без проверенного курса; бюджет требует проверки.' });
    result.rows.push({
      row: row.line, title: values.title!, buyer: values.buyer!, region: values.region!,
      price, publicationDate, platform: values.platform ?? '', deadline, procurementNumber, sourceUrl: source.url, sourceKey: source.key,
      description: values.description ?? '', industry, currency,
    });
  }
  return result;
}
