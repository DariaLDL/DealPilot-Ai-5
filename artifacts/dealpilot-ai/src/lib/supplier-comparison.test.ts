import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateSupplierTotalCostKopecks,
  formatRublesFromKopecks,
  getSupplierComparisonLeaders,
  paymentTypeLabels,
  type SupplierComparisonQuote,
} from "./supplier-comparison.ts";

const quote = (overrides: Partial<SupplierComparisonQuote> = {}): SupplierComparisonQuote => ({
  id: "s-1",
  name: "Поставщик",
  unitPrice: 125.5,
  minimumOrderQuantity: 10,
  deliveryCost: 500,
  deliveryDays: 8,
  paymentType: "partial_prepay",
  ...overrides,
});

test("full purchase cost is unit price times minimum order plus delivery", () => {
  assert.equal(calculateSupplierTotalCostKopecks(quote()), 175_500n);
  assert.equal(formatRublesFromKopecks(175_500n), "1 755 ₽");
});

test("missing cost inputs remain unknown and zero delivery is treated as an explicit value", () => {
  assert.equal(calculateSupplierTotalCostKopecks(quote({ deliveryCost: null })), null);
  assert.equal(calculateSupplierTotalCostKopecks(quote({ unitPrice: null })), null);
  assert.equal(calculateSupplierTotalCostKopecks(quote({ minimumOrderQuantity: null })), null);
  assert.equal(calculateSupplierTotalCostKopecks(quote({ deliveryCost: 0 })), 125_500n);
  assert.equal(formatRublesFromKopecks(null), "Нет данных");
});

test("large quantity totals remain exact in kopecks", () => {
  assert.equal(
    calculateSupplierTotalCostKopecks(quote({
      unitPrice: 999_999_999_999.99,
      minimumOrderQuantity: 1_000_000_000,
      deliveryCost: 0.01,
    })),
    99_999_999_999_999_000_000_001n,
  );
});

test("cost, speed and payment leaders are computed independently and ties are retained", () => {
  const quotes = [
    quote({ id: "cost", unitPrice: 50, minimumOrderQuantity: 10, deliveryCost: 100, deliveryDays: 9, paymentType: "prepaid" }),
    quote({ id: "fast", unitPrice: 100, minimumOrderQuantity: 10, deliveryCost: 100, deliveryDays: 2, paymentType: "partial_prepay" }),
    quote({ id: "terms", unitPrice: 100, minimumOrderQuantity: 10, deliveryCost: 100, deliveryDays: 4, paymentType: "deferred" }),
    quote({ id: "terms-tie", unitPrice: 100, minimumOrderQuantity: 10, deliveryCost: 100, deliveryDays: 4, paymentType: "deferred" }),
  ];
  assert.deepEqual(getSupplierComparisonLeaders(quotes), {
    lowestCost: ["cost"],
    fastestDelivery: ["fast"],
    bestPaymentTerms: ["terms", "terms-tie"],
  });
});

test("unknown cost, delivery and custom payment terms never receive a false highlight", () => {
  const quotes = [
    quote({ id: "unknown", unitPrice: null, deliveryDays: null, paymentType: "custom" }),
    quote({ id: "known", unitPrice: 50, deliveryDays: 3, paymentType: "custom" }),
  ];
  assert.deepEqual(getSupplierComparisonLeaders(quotes), {
    lowestCost: ["known"],
    fastestDelivery: ["known"],
    bestPaymentTerms: [],
  });
  assert.equal(paymentTypeLabels.deferred, "Отсрочка платежа");
});
