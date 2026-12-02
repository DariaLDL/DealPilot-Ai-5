import assert from "node:assert/strict";
import test from "node:test";
import {
  procurementApplicationHref,
  procurementApplicationInput,
} from "./procurement-application.ts";

test("demo purchase prefill leaves unknown number, exact amount, and source blank", () => {
  const input = procurementApplicationInput({
    source: "demo",
    id: "dp-003",
    title: "Комплексная поставка офисной мебели",
    buyer: "АНО «Городская среда»",
    deadline: "2026-11-24",
  });

  assert.equal(input.category, "Закупка");
  assert.equal(input.procurementNumber, null);
  assert.equal(input.procurementAmount, null);
  assert.equal(input.procurementCurrency, null);
  assert.equal(input.link, "");
  assert.equal(input.procurementDeadline, "2026-11-24");
  assert.equal(input.linkedProcurementSource, "demo");
  assert.equal(input.linkedProcurementId, "dp-003");
  assert.equal(input.preparationChecklist.length, 5);
  assert.equal(input.participationDecision, null);
});

test("imported purchase prefill transfers available official record fields", () => {
  const input = procurementApplicationInput({
    source: "imported",
    id: "3d3f8b92-64ce-4cdd-866e-6445b499b462",
    title: "Закупка офисной мебели",
    buyer: "ООО «Покупатель»",
    procurementNumber: "TEST-2026-001",
    amount: 850000,
    currency: "RUB",
    deadline: "2026-12-01",
    sourceUrl: "https://example.org/tender/1",
  });

  assert.equal(input.procurementNumber, "TEST-2026-001");
  assert.equal(input.procurementAmount, 850000);
  assert.equal(input.procurementCurrency, "RUB");
  assert.equal(input.procurementDeadline, "2026-12-01");
  assert.equal(input.link, "https://example.org/tender/1");
  assert.equal(input.linkedProcurementSource, "imported");
  assert.equal(input.linkedProcurementId, "3d3f8b92-64ce-4cdd-866e-6445b499b462");
});

test("origin links route back to the matching demo or imported card", () => {
  assert.equal(procurementApplicationHref("demo", "dp 003"), "/?open=dp+003");
  assert.equal(
    procurementApplicationHref("imported", "abc-123"),
    "/real?open=abc-123",
  );
  assert.equal(
    procurementApplicationHref("demo", "dp-003", "finance"),
    "/?open=dp-003&tab=finance",
  );
});
