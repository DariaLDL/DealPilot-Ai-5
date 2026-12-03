import type {
  SupplierComparisonPaymentType,
  SupplierComparisonSupplier,
} from "@workspace/api-client-react";

export type SupplierComparisonQuote = Pick<
  SupplierComparisonSupplier,
  | "id"
  | "name"
  | "unitPrice"
  | "minimumOrderQuantity"
  | "deliveryCost"
  | "deliveryDays"
  | "paymentType"
>;

export type SupplierComparisonLeaders = {
  lowestCost: string[];
  fastestDelivery: string[];
  bestPaymentTerms: string[];
};

const paymentPreference: Record<SupplierComparisonPaymentType, number | null> = {
  prepaid: 1,
  partial_prepay: 2,
  on_delivery: 3,
  deferred: 4,
  custom: null,
};

/**
 * Returns total purchase cost in kopecks, or null when any cost input is unknown.
 * BigInt keeps price × quantity exact even for large supplier minimums.
 */
export function calculateSupplierTotalCostKopecks(
  supplier: Pick<SupplierComparisonQuote, "unitPrice" | "minimumOrderQuantity" | "deliveryCost">,
): bigint | null {
  const { unitPrice, minimumOrderQuantity, deliveryCost } = supplier;
  if (unitPrice === null || minimumOrderQuantity === null || deliveryCost === null) return null;
  if (!Number.isFinite(unitPrice) || !Number.isFinite(deliveryCost)
    || unitPrice < 0 || deliveryCost < 0
    || !Number.isInteger(minimumOrderQuantity) || minimumOrderQuantity < 1) return null;
  const unitPriceKopecks = BigInt(Math.round(unitPrice * 100));
  const deliveryKopecks = BigInt(Math.round(deliveryCost * 100));
  return unitPriceKopecks * BigInt(minimumOrderQuantity) + deliveryKopecks;
}

export function formatRublesFromKopecks(value: bigint | null): string {
  if (value === null) return "Нет данных";
  const rubles = value / 100n;
  const kopecks = value % 100n;
  const formattedRubles = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(rubles);
  return kopecks === 0n
    ? `${formattedRubles} ₽`
    : `${formattedRubles},${kopecks.toString().padStart(2, "0")} ₽`;
}

function idsAtMinimum<T>(
  quotes: readonly T[],
  getValue: (quote: T) => bigint | number | null,
): string[] {
  const values = quotes
    .map((quote) => ({ quote, value: getValue(quote) }))
    .filter((entry): entry is { quote: T & { id: string }; value: bigint | number } => (
      entry.value !== null && typeof (entry.quote as { id?: unknown }).id === "string"
    ));
  if (!values.length) return [];
  let best = values[0]!.value;
  for (const item of values.slice(1)) {
    if (item.value < best) best = item.value;
  }
  return values
    .filter((item) => item.value === best)
    .map((item) => (item.quote as T & { id: string }).id);
}

export function getSupplierComparisonLeaders(
  quotes: readonly SupplierComparisonQuote[],
): SupplierComparisonLeaders {
  const lowestCost = idsAtMinimum(quotes, calculateSupplierTotalCostKopecks);
  const fastestDelivery = idsAtMinimum(
    quotes,
    (quote) => quote.deliveryDays === null ? null : quote.deliveryDays,
  );
  const rankedPayment = quotes
    .map((quote) => ({ id: quote.id, rank: paymentPreference[quote.paymentType] }))
    .filter((item): item is { id: string; rank: number } => item.rank !== null);
  const bestPaymentRank = rankedPayment.length
    ? Math.max(...rankedPayment.map((item) => item.rank))
    : null;
  const bestPaymentTerms = bestPaymentRank === null
    ? []
    : rankedPayment.filter((item) => item.rank === bestPaymentRank).map((item) => item.id);
  return { lowestCost, fastestDelivery, bestPaymentTerms };
}

export const paymentTypeLabels: Record<SupplierComparisonPaymentType, string> = {
  prepaid: "Предоплата",
  partial_prepay: "Частичная предоплата",
  on_delivery: "Оплата при поставке",
  deferred: "Отсрочка платежа",
  custom: "Индивидуальные условия",
};

export const paymentComparisonNote =
  "Сравнение условий оплаты только по типу: меньше аванса и более поздняя оплата предпочтительнее. Остальные условия проверьте отдельно.";
