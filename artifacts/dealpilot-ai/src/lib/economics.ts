export type EconomicsInput = {
  initialPrice: number | null;
  plannedDiscountPercent: number;
  productCost: number | null;
  logistics: number | null;
  installation: number | null;
  bankGuarantee: number | null;
  otherCosts: number | null;
};

export type EconomicsResult = {
  offerPrice: number | null;
  totalCosts: number | null;
  profit: number | null;
  salesMarginPercent: number | null;
  breakEvenOfferPrice: number | null;
  unprofitable: boolean;
};

export type DiscountLimit = {
  maxDiscountPercent: number | null;
  reason: 'incomplete' | 'zero-price' | 'unreachable' | 'target-not-set' | null;
};

export const STANDARD_SCENARIO_DISCOUNTS = [0, 5, 10, 15, 20, 25, 30] as const;
export const MAX_ECONOMICS_AMOUNT = 999_999_999_999.99;

const roundMoney = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

export function calculateEconomics(input: EconomicsInput): EconomicsResult {
  const offerPrice = input.initialPrice === null
    ? null
    : roundMoney(input.initialPrice * (1 - input.plannedDiscountPercent / 100));
  const costs = [input.productCost, input.logistics, input.installation, input.bankGuarantee, input.otherCosts];
  const totalCosts = costs.some((cost) => cost === null)
    ? null
    : roundMoney(costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0));
  const profit = offerPrice === null || totalCosts === null
    ? null
    : roundMoney(offerPrice - totalCosts);
  const salesMarginPercent = profit === null || offerPrice === null || offerPrice <= 0
    ? null
    : roundMoney((profit / offerPrice) * 100);
  return {
    offerPrice,
    totalCosts,
    profit,
    salesMarginPercent,
    breakEvenOfferPrice: totalCosts,
    unprofitable: profit !== null && profit < 0,
  };
}

export function calculateScenario(input: EconomicsInput, discountPercent: number): EconomicsResult {
  return calculateEconomics({ ...input, plannedDiscountPercent: discountPercent });
}

export function calculateMaxDiscount(input: EconomicsInput, minimumSalesMarginPercent: number | null = null): DiscountLimit {
  const base = calculateEconomics({ ...input, plannedDiscountPercent: 0 });
  if (input.initialPrice === null || base.totalCosts === null) return { maxDiscountPercent: null, reason: 'incomplete' };
  if (input.initialPrice <= 0) return { maxDiscountPercent: null, reason: 'zero-price' };
  if (minimumSalesMarginPercent !== null && (!Number.isFinite(minimumSalesMarginPercent) || minimumSalesMarginPercent < 0 || minimumSalesMarginPercent >= 100)) {
    return { maxDiscountPercent: null, reason: 'target-not-set' };
  }

  const requiredOffer = minimumSalesMarginPercent === null
    ? base.totalCosts
    : base.totalCosts / (1 - minimumSalesMarginPercent / 100);
  const rawLimit = ((input.initialPrice - requiredOffer) / input.initialPrice) * 100;
  if (rawLimit < -0.000001) return { maxDiscountPercent: null, reason: 'unreachable' };
  return {
    maxDiscountPercent: Math.round(Math.min(100, Math.max(0, rawLimit)) * 100) / 100,
    reason: null,
  };
}

export function validateEconomicsInput(input: EconomicsInput): string | null {
  const amounts: Array<[string, number | null]> = [
    ['Начальная цена', input.initialPrice],
    ['Себестоимость', input.productCost],
    ['Логистика', input.logistics],
    ['Монтаж', input.installation],
    ['Банковская гарантия', input.bankGuarantee],
    ['Прочие расходы', input.otherCosts],
  ];
  for (const [label, value] of amounts) {
    if (value === null) continue;
    if (!Number.isFinite(value) || value < 0 || value > MAX_ECONOMICS_AMOUNT) {
      return `${label}: сумма должна быть от 0 до ${MAX_ECONOMICS_AMOUNT} ₽.`;
    }
    if (Math.abs(value * 100 - Math.round(value * 100)) > 0.00001) {
      return `${label}: укажите не более двух знаков после запятой.`;
    }
  }
  if (!Number.isFinite(input.plannedDiscountPercent) || input.plannedDiscountPercent < 0 || input.plannedDiscountPercent > 100) {
    return 'Планируемый дисконт должен быть от 0 до 100%.';
  }
  if (Math.abs(input.plannedDiscountPercent * 100 - Math.round(input.plannedDiscountPercent * 100)) > 0.00001) {
    return 'Укажите не более двух знаков после запятой для дисконта.';
  }
  return null;
}
