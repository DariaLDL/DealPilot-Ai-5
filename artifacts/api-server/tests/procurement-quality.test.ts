import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateProcurementQuality } from "../src/lib/procurement-quality.ts";

describe("Procurement quality", () => {
  it("should score complete procurement as 100", () => {
    const result = evaluateProcurementQuality({
      title: "Поставка офисной мебели",
      buyer: "ООО Тест",
      price: 500000,
      deadline: "2026-12-01",
      sourceUrl: "https://example.com/tender/123",
    });

    assert.equal(result.score, 100);
    assert.equal(result.level, "high");
    assert.equal(result.issues.length, 0);
  });

  it("should detect missing fields", () => {
    const result = evaluateProcurementQuality({
      title: "Поставка мебели",
    });

    assert.equal(result.score, 20);
    assert.equal(result.level, "low");
    assert.equal(result.issues.length, 4);
  });
});
