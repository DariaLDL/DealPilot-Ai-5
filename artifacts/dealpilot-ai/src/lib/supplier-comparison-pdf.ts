import type { TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import type { SupplierComparisonProject, SupplierComparisonSupplier } from "@workspace/api-client-react";
import { createComparisonPdfBlob, downloadComparisonPdf } from "./comparison-pdf.ts";
import {
  calculateSupplierTotalCostKopecks,
  formatRublesFromKopecks,
  getSupplierComparisonLeaders,
  paymentComparisonNote,
  paymentTypeLabels,
} from "./supplier-comparison.ts";

type SupplierComparisonRow = {
  label: string;
  values: string[];
  leaderIds?: string[];
};

export function buildSupplierComparisonRows(
  suppliers: readonly SupplierComparisonSupplier[],
): SupplierComparisonRow[] {
  const leaders = getSupplierComparisonLeaders(suppliers);
  const paymentNames = Object.fromEntries(suppliers.map((supplier) => [
    supplier.id,
    [paymentTypeLabels[supplier.paymentType], supplier.paymentTerms].filter(Boolean).join(" · "),
  ]));
  const contact = (supplier: SupplierComparisonSupplier) => [
    supplier.contactName,
    supplier.phone,
    supplier.email,
    supplier.website,
  ].filter(Boolean).join("\n") || "Нет контактов";

  return [
    { label: "Поставщик и контакты", values: suppliers.map((supplier) => `${supplier.name}\n${contact(supplier)}`) },
    { label: "Цена за единицу", values: suppliers.map((supplier) => supplier.unitPrice === null ? "Нет данных" : `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(supplier.unitPrice)} ₽`) },
    { label: "Минимальный заказ", values: suppliers.map((supplier) => supplier.minimumOrderQuantity === null ? "Нет данных" : `${new Intl.NumberFormat("ru-RU").format(supplier.minimumOrderQuantity)} ед.`) },
    { label: "Стоимость доставки", values: suppliers.map((supplier) => supplier.deliveryCost === null ? "Нет данных" : `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(supplier.deliveryCost)} ₽`) },
    { label: "Срок доставки", values: suppliers.map((supplier) => supplier.deliveryDays === null ? "Нет данных" : `${supplier.deliveryDays} дн.`), leaderIds: leaders.fastestDelivery },
    { label: "Полная стоимость по MOQ", values: suppliers.map((supplier) => formatRublesFromKopecks(calculateSupplierTotalCostKopecks(supplier))), leaderIds: leaders.lowestCost },
    { label: "Условия оплаты", values: suppliers.map((supplier) => paymentNames[supplier.id] || "Не указаны"), leaderIds: leaders.bestPaymentTerms },
    { label: "Комментарии", values: suppliers.map((supplier) => supplier.comments || "Нет данных") },
    { label: "Риски", values: suppliers.map((supplier) => supplier.risks || "Нет данных") },
  ];
}

export function buildSupplierComparisonPdfDefinition(
  project: SupplierComparisonProject,
  generatedAt: Date = new Date(),
): TDocumentDefinitions {
  const dateLabel = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(generatedAt);
  const rows = buildSupplierComparisonRows(project.suppliers);
  const tableBody: TableCell[][] = [
    [
      { text: "Показатель", style: "tableHeader" },
      ...project.suppliers.map((supplier) => ({ text: supplier.name, style: "tableHeader" })),
    ],
    ...rows.map((row) => [
      { text: row.label, style: "rowLabel" },
      ...row.values.map((value, index) => ({
        text: value || "Нет данных",
        ...(row.leaderIds?.includes(project.suppliers[index]!.id) ? { style: "leaderCell" } : {}),
      })),
    ]),
  ];

  return {
    info: {
      title: `Сравнение поставщиков — ${project.title}`,
      subject: project.subject || "Сравнение предложений поставщиков",
      author: "DealPilot",
    },
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [28, 38, 28, 36],
    defaultStyle: {
      font: "Roboto",
      fontSize: 8,
      color: "#364642",
      lineHeight: 1.25,
    },
    header: (currentPage: number, pageCount: number) => ({
      columns: [
        { text: "DEALPILOT  ·  СРАВНЕНИЕ ПОСТАВЩИКОВ", style: "runningHeader" },
        { text: `${currentPage} / ${pageCount}`, alignment: "right", style: "runningHeader" },
      ],
      margin: [28, 14, 28, 0],
    }),
    footer: {
      text: "Сравнение является вспомогательным расчётом по внесённым данным и не гарантирует условия поставки.",
      alignment: "center",
      margin: [28, 0, 28, 14],
      fontSize: 7,
      color: "#748078",
    },
    content: [
      { text: "Сравнение поставщиков", style: "title" },
      { text: `${project.title} · ${project.subject || "Предмет закупки не указан"} · сформировано ${dateLabel}`, style: "subtitle" },
      ...(project.notes ? [{ text: project.notes, style: "projectNotes" }] : []),
      {
        table: {
          headerRows: 1,
          widths: [120, ...project.suppliers.map(() => "*")],
          body: tableBody,
        },
        layout: {
          fillColor: (rowIndex: number) => rowIndex === 0 ? "#edf2eb" : null,
          hLineColor: () => "#dfe4dc",
          vLineColor: () => "#e6e9e3",
          paddingLeft: () => 7,
          paddingRight: () => 7,
          paddingTop: () => 6,
          paddingBottom: () => 6,
        },
      },
      {
        text: [
          "Полная стоимость рассчитана как цена за единицу × минимальный объём заказа + стоимость доставки. ",
          "При неизвестном слагаемом показывается «Нет данных». ",
          paymentComparisonNote,
        ].join(""),
        style: "note",
      },
    ],
    styles: {
      title: { fontSize: 20, bold: true, color: "#243b3b", margin: [0, 0, 0, 3] },
      subtitle: { fontSize: 9, color: "#758078", margin: [0, 0, 11, 0] },
      projectNotes: { fontSize: 8, color: "#53635e", margin: [0, 0, 11, 0] },
      tableHeader: { fontSize: 8, bold: true, color: "#334d42" },
      rowLabel: { fontSize: 8, bold: true, color: "#52645b" },
      leaderCell: { bold: true, color: "#28594e", fillColor: "#eff6ef" },
      runningHeader: { fontSize: 7, bold: true, color: "#76837a", characterSpacing: 0.5 },
      note: { fontSize: 7, color: "#748078", margin: [0, 12, 0, 0], lineHeight: 1.4 },
    },
  };
}

export async function downloadSupplierComparisonPdf(
  project: SupplierComparisonProject,
  filename: string,
): Promise<void> {
  await downloadComparisonPdf(buildSupplierComparisonPdfDefinition(project), filename);
}

export { createComparisonPdfBlob };
