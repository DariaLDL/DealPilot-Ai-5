import { calculateEconomics, validateEconomicsInput, type EconomicsInput } from './economics.ts';
import {
  calculateFinancialAssessment,
  MAX_FINANCIAL_AMOUNT,
  type FinancialScenarioInput,
} from './financial-assessment.ts';
import type { RiskLevel } from './risk-analysis';

export type AnalyticsSource = 'demo' | 'real' | 'test';
export type AnalyticsSourceFilter = 'all' | AnalyticsSource;
export type AnalyticsBudget = { min: number; max: number };

export type AnalyticsRecord = {
  id: string;
  source: AnalyticsSource;
  industry: string;
  score: number | null;
  budget: AnalyticsBudget | null;
  riskLevel: RiskLevel;
  forecastProfit: number | null;
};

export type AnalyticsSummary = {
  records: AnalyticsRecord[];
  total: number;
  sourceCounts: Record<AnalyticsSource, number>;
  knownBudgetCount: number;
  unknownBudgetCount: number;
  budgetMinTotal: number;
  budgetMaxTotal: number;
  highFitCount: number;
  riskCounts: Record<RiskLevel, number>;
  completedFinanceCount: number;
  forecastProfitTotal: number | null;
  industryDistribution: Array<{ label: string; value: number }>;
  fitDistribution: Array<{ label: string; value: number }>;
};

export function completedForecastProfit(input: EconomicsInput | null | undefined): number | null {
  if (!input || input.initialPrice === null || [
    input.productCost,
    input.logistics,
    input.installation,
    input.bankGuarantee,
    input.otherCosts,
  ].some((value) => value === null)) return null;
  if (validateEconomicsInput(input)) return null;
  return calculateEconomics(input).profit;
}

export function completedAssessmentProfit(input: FinancialScenarioInput | null | undefined): number | null {
  if (!input) return null;
  const amounts = [
    input.plannedPrice,
    input.executionCost,
    input.logistics,
    input.otherCosts,
    input.bidSecurity,
    input.contractSecurity,
    input.bankGuaranteeCost,
  ];
  if (amounts.some((amount) => amount === null || !Number.isFinite(amount) || amount < 0 || amount > MAX_FINANCIAL_AMOUNT
    || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001)) return null;
  return calculateFinancialAssessment(input).potentialProfit;
}

export function summarizeAnalytics(
  records: AnalyticsRecord[],
  source: AnalyticsSourceFilter = 'all',
  industry = '',
): AnalyticsSummary {
  const filtered = records.filter((record) =>
    (source === 'all' || record.source === source)
    && (!industry || record.industry === industry),
  );
  const sourceCounts: Record<AnalyticsSource, number> = { demo: 0, real: 0, test: 0 };
  const riskCounts: Record<RiskLevel, number> = { high: 0, medium: 0, low: 0, unknown: 0 };
  const fitCounts = [
    { label: 'Не подходит', value: 0 },
    { label: '0–39%', value: 0 },
    { label: '40–69%', value: 0 },
    { label: '70–100%', value: 0 },
  ];
  const industries = new Map<string, number>();
  let knownBudgetCount = 0;
  let budgetMinTotal = 0;
  let budgetMaxTotal = 0;
  let highFitCount = 0;
  let completedFinanceCount = 0;
  let forecastProfitTotal = 0;

  for (const record of filtered) {
    sourceCounts[record.source] += 1;
    riskCounts[record.riskLevel] += 1;
    const category = record.industry.trim() || 'Категория не указана';
    industries.set(category, (industries.get(category) ?? 0) + 1);

    if (record.score === null) fitCounts[0].value += 1;
    else if (record.score >= 70) {
      fitCounts[3].value += 1;
      highFitCount += 1;
    } else if (record.score >= 40) fitCounts[2].value += 1;
    else fitCounts[1].value += 1;

    if (record.budget && Number.isFinite(record.budget.min) && Number.isFinite(record.budget.max)) {
      knownBudgetCount += 1;
      budgetMinTotal += record.budget.min;
      budgetMaxTotal += record.budget.max;
    }
    if (record.forecastProfit !== null && Number.isFinite(record.forecastProfit)) {
      completedFinanceCount += 1;
      forecastProfitTotal += record.forecastProfit;
    }
  }

  const industryDistribution = [...industries]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'ru'));
  return {
    records: filtered,
    total: filtered.length,
    sourceCounts,
    knownBudgetCount,
    unknownBudgetCount: filtered.length - knownBudgetCount,
    budgetMinTotal,
    budgetMaxTotal,
    highFitCount,
    riskCounts,
    completedFinanceCount,
    forecastProfitTotal: completedFinanceCount ? forecastProfitTotal : null,
    industryDistribution,
    fitDistribution: fitCounts,
  };
}
