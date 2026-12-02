export const FINANCIAL_SCENARIO_TYPES = ['base', 'optimistic', 'pessimistic'] as const;
export type FinancialScenarioType = typeof FINANCIAL_SCENARIO_TYPES[number];

export type FinancialScenarioInput = {
  scenarioType: FinancialScenarioType;
  plannedPrice: number | null;
  executionCost: number | null;
  logistics: number | null;
  otherCosts: number | null;
  bidSecurity: number | null;
  contractSecurity: number | null;
  bankGuaranteeCost: number | null;
};

export type FinancialAssessmentResult = {
  expensesExcludingRefundableSecurity: number | null;
  potentialProfit: number | null;
  revenueMarginPercent: number | null;
  temporaryReserve: number | null;
  unprofitable: boolean;
};

export const MAX_FINANCIAL_AMOUNT = 999_999_999_999.99;
const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function calculateFinancialAssessment(input: FinancialScenarioInput): FinancialAssessmentResult {
  const expenses = [input.executionCost, input.logistics, input.otherCosts, input.bankGuaranteeCost];
  const expensesExcludingRefundableSecurity = expenses.some((value) => value === null)
    ? null
    : roundMoney(expenses.reduce<number>((sum, value) => sum + (value ?? 0), 0));
  const potentialProfit = input.plannedPrice === null || expensesExcludingRefundableSecurity === null
    ? null
    : roundMoney(input.plannedPrice - expensesExcludingRefundableSecurity);
  const revenueMarginPercent = potentialProfit === null || input.plannedPrice === null || input.plannedPrice <= 0
    ? null
    : roundMoney((potentialProfit / input.plannedPrice) * 100);
  const temporaryReserve = input.bidSecurity === null || input.contractSecurity === null
    ? null
    : roundMoney(input.bidSecurity + input.contractSecurity);

  return {
    expensesExcludingRefundableSecurity,
    potentialProfit,
    revenueMarginPercent,
    temporaryReserve,
    unprofitable: potentialProfit !== null && potentialProfit < 0,
  };
}

export function validateFinancialAssessment(scenarios: FinancialScenarioInput[]): string | null {
  if (scenarios.length !== FINANCIAL_SCENARIO_TYPES.length) {
    return 'Должны быть заполнены все три сценария.';
  }
  if (new Set(scenarios.map((scenario) => scenario.scenarioType)).size !== FINANCIAL_SCENARIO_TYPES.length
    || FINANCIAL_SCENARIO_TYPES.some((type) => !scenarios.some((scenario) => scenario.scenarioType === type))) {
    return 'Укажите базовый, оптимистичный и пессимистичный сценарии.';
  }

  const fields: Array<[keyof Omit<FinancialScenarioInput, 'scenarioType'>, string]> = [
    ['plannedPrice', 'Планируемая цена предложения'],
    ['executionCost', 'Себестоимость исполнения'],
    ['logistics', 'Логистика'],
    ['otherCosts', 'Прочие расходы'],
    ['bidSecurity', 'Обеспечение заявки'],
    ['contractSecurity', 'Обеспечение исполнения контракта'],
    ['bankGuaranteeCost', 'Стоимость банковской гарантии'],
  ];
  for (const scenario of scenarios) {
    for (const [field, label] of fields) {
      const value = scenario[field];
      if (value === null) continue;
      if (!Number.isFinite(value) || value < 0 || value > MAX_FINANCIAL_AMOUNT) {
        return `${label}: сумма должна быть от 0 до ${MAX_FINANCIAL_AMOUNT} ₽.`;
      }
      if (Math.abs(value * 100 - Math.round(value * 100)) > 0.00001) {
        return `${label}: укажите не более двух знаков после запятой.`;
      }
    }
  }
  return null;
}

export function blankFinancialScenario(scenarioType: FinancialScenarioType, plannedPrice: number | null): FinancialScenarioInput {
  return {
    scenarioType,
    plannedPrice,
    executionCost: null,
    logistics: null,
    otherCosts: null,
    bidSecurity: null,
    contractSecurity: null,
    bankGuaranteeCost: null,
  };
}
