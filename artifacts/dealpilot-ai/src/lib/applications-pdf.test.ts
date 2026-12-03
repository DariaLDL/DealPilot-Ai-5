import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildApplicationsPdfDefinition } from "./applications-pdf.ts";
import { createComparisonPdfBlob } from "./comparison-pdf.ts";
import type { DealPilotApplication } from "@workspace/api-client-react";

const exec = promisify(execFile);
test("application PDF exports Cyrillic, status and unknown amounts as searchable text", async () => {
  const items = [
    {
      title: "Поставка мебели",
      organization: "Тестовый заказчик",
      status: "В работе",
      orderAmount: 100000,
    },
    {
      title: "Проверка данных",
      organization: "",
      status: "Найдено",
      orderAmount: null,
    },
  ] as DealPilotApplication[];
  const blob = await createComparisonPdfBlob(
    buildApplicationsPdfDefinition(items),
  );
  const dir = await mkdtemp(join(tmpdir(), "dealpilot-applications-pdf-"));
  try {
    const path = join(dir, "report.pdf");
    await writeFile(path, Buffer.from(await blob.arrayBuffer()));
    const { stdout } = await exec("pdftotext", ["-layout", path, "-"]);
    for (const text of [
      "Отчёт по заявкам",
      "Поставка мебели",
      "Тестовый заказчик",
      "В работе",
      "100",
      "Нет данных",
    ])
      assert.ok(stdout.includes(text), text);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
