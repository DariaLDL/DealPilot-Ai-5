import assert from "node:assert/strict";
import test from "node:test";
import type { SupplierComparisonProject } from "@workspace/api-client-react";
import {
  buildSupplierComparisonPdfDefinition,
  buildSupplierComparisonRows,
  createComparisonPdfBlob,
} from "./supplier-comparison-pdf.ts";

const project: SupplierComparisonProject = {
  id: "project-1",
  title: "Мебель для офиса",
  subject: "Рабочие столы",
  notes: "Проверить гарантию и сроки.",
  createdAt: "2026-11-04T10:00:00.000Z",
  updatedAt: "2026-11-04T10:00:00.000Z",
  suppliers: [
    {
      id: "s1",
      projectId: "project-1",
      name: "Поставщик Север",
      contactName: "Иван Иванов",
      phone: "+7 900 000-00-01",
      email: "sales@example.org",
      website: "https://example.org",
      unitPrice: 1000,
      minimumOrderQuantity: 10,
      deliveryCost: 1000,
      deliveryDays: 8,
      paymentType: "prepaid",
      paymentTerms: "100% до отгрузки",
      comments: "Гарантия 2 года.",
      risks: "Уточнить наличие.",
      createdAt: "2026-11-04T10:00:00.000Z",
      updatedAt: "2026-11-04T10:00:00.000Z",
    },
    {
      id: "s2",
      projectId: "project-1",
      name: "Поставщик Восток",
      contactName: "",
      phone: "",
      email: "",
      website: "",
      unitPrice: null,
      minimumOrderQuantity: null,
      deliveryCost: null,
      deliveryDays: 5,
      paymentType: "deferred",
      paymentTerms: "30 дней",
      comments: "",
      risks: "",
      createdAt: "2026-11-04T10:00:00.000Z",
      updatedAt: "2026-11-04T10:00:00.000Z",
    },
  ],
};

test("supplier report includes contacts, criteria, payment terms and explicit unknowns", () => {
  const rows = buildSupplierComparisonRows(project.suppliers);
  assert.deepEqual(rows.map((row) => row.label), [
    "Поставщик и контакты",
    "Цена за единицу",
    "Минимальный заказ",
    "Стоимость доставки",
    "Срок доставки",
    "Полная стоимость по MOQ",
    "Условия оплаты",
    "Комментарии",
    "Риски",
  ]);
  assert.equal(rows[0]!.values[0], "Поставщик Север\nИван Иванов\n+7 900 000-00-01\nsales@example.org\nhttps://example.org");
  assert.equal(rows[5]!.values[0], "11 000 ₽");
  assert.equal(rows[5]!.values[1], "Нет данных");
  assert.deepEqual(rows[5]!.leaderIds, ["s1"]);
  assert.deepEqual(rows[4]!.leaderIds, ["s2"]);
  assert.deepEqual(rows[6]!.leaderIds, ["s2"]);
});

test("supplier PDF definition preserves Cyrillic, project notes and separate criterion highlights", async () => {
  const definition = buildSupplierComparisonPdfDefinition(project, new Date("2026-11-04T12:00:00.000Z"));
  const content = definition.content as Array<{ text?: string; table?: { body: Array<Array<{ text?: string; style?: string }>> } }>;
  assert.equal(content[0]?.text, "Сравнение поставщиков");
  assert.ok(content.some((item) => item.text === "Проверить гарантию и сроки."));
  const table = content.find((item) => item.table)?.table;
  assert.ok(table);
  assert.ok(table.body.flat().some((cell) => cell.text === "Нет данных"));
  assert.ok(table.body.flat().filter((cell) => cell.style === "leaderCell").length >= 3);
  const blob = await createComparisonPdfBlob(definition);
  assert.equal(blob.type, "application/pdf");
  assert.ok(blob.size > 1000);
});
