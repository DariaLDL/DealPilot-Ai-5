import type { TDocumentDefinitions } from "pdfmake/interfaces";
import type { DealPilotApplication } from "@workspace/api-client-react";

export function buildApplicationsPdfDefinition(
  items: DealPilotApplication[],
  generatedAt = new Date(),
): TDocumentDefinitions {
  const money = (n: number) => n.toLocaleString("ru-RU") + " ₽";
  return {
    info: { title: "Отчёт по заявкам — DealPilot AI", author: "DealPilot AI" },
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [28, 32, 28, 32],
    defaultStyle: { font: "Roboto", fontSize: 10 },
    content: [
      {
        text: "Отчёт по заявкам",
        fontSize: 22,
        bold: true,
        margin: [0, 0, 0, 12],
      },
      {
        text: "Сформировано: " + generatedAt.toLocaleDateString("ru-RU"),
        margin: [0, 0, 0, 8],
      },
      {
        text:
          "Сумма заявок: " +
          money(items.reduce((sum, item) => sum + (item.orderAmount ?? 0), 0)),
        margin: [0, 0, 0, 12],
      },
      items.length
        ? {
            table: {
              headerRows: 1,
              widths: ["*", "*", 100, 100],
              body: [
                ["Заявка", "Организация", "Статус", "Сумма"],
                ...items.map((item) => [
                  item.title,
                  item.organization || "Не указана",
                  item.status,
                  item.orderAmount == null
                    ? "Нет данных"
                    : money(item.orderAmount),
                ]),
              ],
            },
            layout: "lightHorizontalLines",
          }
        : { text: "Заявок пока нет." },
    ],
  };
}
