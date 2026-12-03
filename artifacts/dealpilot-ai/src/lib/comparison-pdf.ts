import type { TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';

export type ComparisonPdfRow = {
  title: string;
  buyer: string;
  price: string;
  deadline: string;
  score: string;
  risk: string;
  potentialProfit: string;
  profitability: string;
};

export function buildComparisonPdfDefinition(
  rows: ComparisonPdfRow[],
  recommendation: string,
  generatedAt: Date = new Date(),
): TDocumentDefinitions {
  const dateLabel = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(generatedAt);

  const body: TableCell[][] = [
    [
      { text: 'Показатель', style: 'tableHeader' },
      ...rows.map((_, index) => ({ text: `Закупка ${index + 1}`, style: 'tableHeader' })),
    ],
    [{ text: 'Название закупки', style: 'rowLabel' }, ...rows.map((row) => row.title || 'Нет данных')],
    [{ text: 'Заказчик', style: 'rowLabel' }, ...rows.map((row) => row.buyer || 'Нет данных')],
    [{ text: 'Цена закупки', style: 'rowLabel' }, ...rows.map((row) => row.price || 'Нет данных')],
    [{ text: 'Срок подачи заявки', style: 'rowLabel' }, ...rows.map((row) => row.deadline || 'Нет данных')],
    [{ text: 'Соответствие профилю', style: 'rowLabel' }, ...rows.map((row) => row.score || 'Нет данных')],
    [{ text: 'Уровень риска', style: 'rowLabel' }, ...rows.map((row) => row.risk || 'Нет данных')],
    [{ text: 'Потенциальная прибыль', style: 'rowLabel' }, ...rows.map((row) => row.potentialProfit || 'Нет данных')],
    [{ text: 'Рентабельность', style: 'rowLabel' }, ...rows.map((row) => row.profitability || 'Нет данных')],
  ];

  return {
    info: {
      title: 'Сравнение закупок — DealPilot AI',
      subject: 'Сравнение выбранных закупок',
      author: 'DealPilot AI',
    },
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [28, 38, 28, 36],
    defaultStyle: {
      font: 'Roboto',
      fontSize: 8,
      color: '#364642',
      lineHeight: 1.25,
    },
    header: (currentPage: number, pageCount: number) => ({
      columns: [
        { text: 'DEALPILOT AI  ·  СРАВНЕНИЕ ЗАКУПОК', style: 'runningHeader' },
        { text: `${currentPage} / ${pageCount}`, alignment: 'right', style: 'runningHeader' },
      ],
      margin: [28, 14, 28, 0],
    }),
    footer: {
      text: 'Расчётные показатели не гарантируют прибыль или заключение контракта.',
      alignment: 'center',
      margin: [28, 0, 28, 14],
      fontSize: 7,
      color: '#748078',
    },
    content: [
      { text: 'Сравнение закупок', style: 'title' },
      { text: `Сформировано ${dateLabel} · ${rows.length} закупки`, style: 'subtitle' },
      { text: 'Итоговая рекомендация', style: 'sectionHeading' },
      { text: recommendation || 'Нет данных', style: 'recommendation' },
      {
        table: {
          headerRows: 1,
          widths: [118, ...rows.map(() => '*')],
          body,
        },
        layout: {
          fillColor: (rowIndex: number) => rowIndex === 0 ? '#edf2eb' : null,
          hLineColor: () => '#dfe4dc',
          vLineColor: () => '#e6e9e3',
          paddingLeft: () => 7,
          paddingRight: () => 7,
          paddingTop: () => 6,
          paddingBottom: () => 6,
        },
      },
      {
        text: 'Отчёт сформирован по текущему профилю компании и сохранённым данным DealPilot AI. Пустые или неполные финансовые расчёты показаны как «Нет данных». Перед принятием решения проверьте закупку и первоисточник.',
        style: 'note',
      },
    ],
    styles: {
      title: { fontSize: 20, bold: true, color: '#243b3b', margin: [0, 0, 0, 3] },
      subtitle: { fontSize: 9, color: '#758078', margin: [0, 0, 17, 0] },
      sectionHeading: { fontSize: 10, bold: true, color: '#344b43', margin: [0, 0, 6, 0] },
      recommendation: {
        fontSize: 9,
        color: '#4d5e54',
        fillColor: '#f2f6ef',
        margin: [0, 0, 0, 14],
      },
      tableHeader: { fontSize: 8, bold: true, color: '#334d42' },
      rowLabel: { fontSize: 8, bold: true, color: '#52645b' },
      runningHeader: { fontSize: 7, bold: true, color: '#76837a', characterSpacing: 0.5 },
      note: { fontSize: 7, color: '#748078', margin: [0, 12, 0, 0], lineHeight: 1.4 },
    },
  };
}

export async function createComparisonPdfBlob(definition: TDocumentDefinitions): Promise<Blob> {
  const [pdfMakeModule, fontModule] = await Promise.all([
    import('pdfmake/build/pdfmake.js'),
    import('pdfmake/build/vfs_fonts.js'),
  ]);
  const pdfMake = (pdfMakeModule as unknown as {
    default?: typeof pdfMakeModule;
  }).default ?? pdfMakeModule;
  const virtualFileSystem = (fontModule as unknown as {
    default?: Record<string, string>;
  }).default ?? fontModule as unknown as Record<string, string>;

  pdfMake.addVirtualFileSystem(virtualFileSystem);
  pdfMake.addFonts({
    Roboto: {
      normal: 'Roboto-Regular.ttf',
      bold: 'Roboto-Medium.ttf',
      italics: 'Roboto-Italic.ttf',
      bolditalics: 'Roboto-MediumItalic.ttf',
    },
  });

  const pdf = pdfMake.createPdf(definition) as unknown as {
    getBlob: (callback: (blob: Blob) => void) => void;
  };
  return new Promise((resolve, reject) => {
    try {
      pdf.getBlob(resolve);
    } catch (error) {
      reject(error);
    }
  });
}

export async function downloadComparisonPdf(
  definition: TDocumentDefinitions,
  filename: string,
): Promise<void> {
  const blob = await createComparisonPdfBlob(definition);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
