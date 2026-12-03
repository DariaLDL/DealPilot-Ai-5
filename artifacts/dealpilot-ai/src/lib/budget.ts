export type ProcurementBudget = {
  budgetMin?: number | null;
  budgetMax?: number | null;
  budgetPrice?: number | null;
};

export type BudgetBounds = { min: number; max: number };
export type BudgetAssessment = {
  status: 'fits' | 'partial' | 'outside' | 'unknown';
  label: string;
  allowed: boolean;
  requiresReview: boolean;
  explanation: string;
  overlap: BudgetBounds | null;
};

const validAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const money = (value: number) => new Intl.NumberFormat('ru-RU').format(value);
const rangeText = ({ min, max }: BudgetBounds) =>
  min === max ? `${money(min)} ₽` : `${money(min)}–${money(max)} ₽`;

// A lone range endpoint is not an exact price. Never invent its missing bound.
export function readBudget(budget: ProcurementBudget): BudgetBounds | null {
  if (budget.budgetPrice != null) {
    return validAmount(budget.budgetPrice) ? { min: budget.budgetPrice, max: budget.budgetPrice } : null;
  }
  if (!validAmount(budget.budgetMin) || !validAmount(budget.budgetMax) || budget.budgetMax < budget.budgetMin) return null;
  return { min: budget.budgetMin, max: budget.budgetMax };
}

export function assessBudget(
  budget: ProcurementBudget,
  company: { minBudgetRub: number; maxBudgetRub: number },
): BudgetAssessment {
  const companyRange = { min: company.minBudgetRub, max: company.maxBudgetRub };
  if (!validAmount(companyRange.min) || !validAmount(companyRange.max) || companyRange.max < companyRange.min) {
    return { status: 'outside', label: 'Бюджет не подходит', allowed: false, requiresReview: false, overlap: null, explanation: 'В профиле указан некорректный диапазон бюджета. Исправьте настройки компании.' };
  }
  const bounds = readBudget(budget);
  if (!bounds) {
    return { status: 'unknown', label: 'Бюджет неизвестен', allowed: true, requiresReview: true, overlap: null, explanation: 'Бюджет неизвестен: стоимость не указана, диапазон неполный или некорректный. Соответствие бюджету не подтверждено; проверьте документы закупки. Цена не подставляется.' };
  }
  const overlap = { min: Math.max(bounds.min, companyRange.min), max: Math.min(bounds.max, companyRange.max) };
  if (overlap.min > overlap.max) {
    return { status: 'outside', label: 'Бюджет не подходит', allowed: false, requiresReview: false, overlap: null, explanation: `Бюджет не подходит: ${rangeText(bounds)} не пересекается с диапазоном компании ${rangeText(companyRange)}.` };
  }
  if (bounds.min >= companyRange.min && bounds.max <= companyRange.max) {
    return { status: 'fits', label: 'Бюджет подходит', allowed: true, requiresReview: false, overlap, explanation: `Бюджет подходит: ${rangeText(bounds)} ${bounds.min === bounds.max ? 'находится в диапазоне' : 'полностью входит в диапазон'} компании ${rangeText(companyRange)}. Это оценка указанной стоимости, а не гарантия заключения контракта.` };
  }
  return { status: 'partial', label: 'Частичное соответствие — требуется проверка', allowed: true, requiresReview: true, overlap, explanation: `Частичное соответствие — требуется проверка: диапазон закупки ${rangeText(bounds)} пересекается с диапазоном компании ${rangeText(companyRange)} на участке ${rangeText(overlap)}. Пересечение не доказывает возможность заключить контракт по подходящей цене; проверьте условия и фактическую стоимость.` };
}

export function matchesBudgetFilter(budget: ProcurementBudget, min?: number, max?: number): boolean {
  if (min === undefined && max === undefined) return true;
  if ((min !== undefined && !validAmount(min)) || (max !== undefined && !validAmount(max))) return false;
  const bounds = readBudget(budget);
  const lower = min ?? 0;
  const upper = max ?? Infinity;
  return !!bounds && lower <= upper && bounds.max >= lower && bounds.min <= upper;
}
