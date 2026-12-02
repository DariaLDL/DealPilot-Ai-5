import type { Opportunity } from "../data/opportunities";
import {
  analyzeOpportunityRisks,
  summarizeRisk,
  type RiskSourceContext,
  type SavedRiskScenario,
} from "./risk-analysis.ts";
import { calculateEconomics, validateEconomicsInput, type EconomicsInput } from "./economics.ts";
import type { ScoreBreakdown } from "./scoring";

export const PRIORITY_WEIGHTS = {
  fit: 35,
  profitability: 25,
  risks: 20,
  deadline: 10,
  completeness: 10,
} as const;

export type PriorityCriterionId = keyof typeof PRIORITY_WEIGHTS;
export type PriorityCriterion = {
  id: PriorityCriterionId;
  label: string;
  weight: number;
  score: number | null;
  explanation: string;
};

export type ProcurementPriority = {
  status: "rated" | "insufficient" | "rejected";
  score: number | null;
  suitable: boolean;
  criteria: PriorityCriterion[];
  missingCriteria: string[];
  isPromising: boolean;
};

export type PriorityListingDetails = {
  publicationDate?: string | null;
  procurementNumber?: string | null;
  platform?: string | null;
  sourceUrl?: string | null;
  budgetKnown?: boolean;
};

export type ProcurementPriorityInput = {
  opportunity: Opportunity;
  fit: ScoreBreakdown;
  economics?: EconomicsInput | null;
  source: RiskSourceContext;
  listing?: PriorityListingDetails;
  scenarios?: SavedRiskScenario[];
  now?: Date;
};

const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));
const present = (value: string | null | undefined) => !!value?.trim();

function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() === Number(match[1])
    && date.getMonth() === Number(match[2]) - 1
    && date.getDate() === Number(match[3])
    ? date
    : null;
}

function daysUntil(date: Date, now: Date): number {
  const asUtcDay = (value: Date) => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
  return Math.round((asUtcDay(date) - asUtcDay(now)) / 86_400_000);
}

function deadlineScore(deadline: string, now: Date): { score: number | null; explanation: string } {
  const parsed = parseLocalDate(deadline);
  if (!parsed) {
    return { score: null, explanation: "Дата окончания подачи заявок неизвестна или некорректна." };
  }
  const days = daysUntil(parsed, now);
  if (days <= 0) {
    return {
      score: 0,
      explanation: days === 0
        ? "По указанной дате срок заканчивается сегодня; точное время и актуальный статус нужно проверить."
        : `Указанная дата прошла ${Math.abs(days)} дн. назад; текущий статус извещения не проверен.`,
    };
  }
  const score = days <= 3 ? 20 : days <= 7 ? 40 : days <= 14 ? 70 : days <= 30 ? 85 : 100;
  return {
    score,
    explanation: `До указанной даты ${days} дн. Внутренние пороги: 1–3 дн. — 20, 4–7 — 40, 8–14 — 70, 15–30 — 85, больше 30 — 100 баллов; текущий статус не проверен.`,
  };
}

function completeness(
  opportunity: Opportunity,
  listing: PriorityListingDetails | undefined,
): { score: number; explanation: string } {
  const hasBudget = listing?.budgetKnown
    ?? ((opportunity.budgetPrice !== null && opportunity.budgetPrice !== undefined)
      || (opportunity.budgetMin !== null && opportunity.budgetMin !== undefined
        && opportunity.budgetMax !== null && opportunity.budgetMax !== undefined));
  const fields = [
    ["Название", present(opportunity.title)],
    ["Заказчик", present(opportunity.buyer)],
    ["Категория", present(opportunity.industry)],
    ["Регион", present(opportunity.region)],
    ["Бюджет", hasBudget],
    ["Дедлайн", !!parseLocalDate(opportunity.deadline)],
    ["Описание", present(opportunity.description)],
    ["Дата публикации", !!parseLocalDate(listing?.publicationDate ?? "")],
    ["Номер закупки", present(listing?.procurementNumber)],
    ["Площадка", present(listing?.platform)],
    ["Ссылка на первоисточник", present(listing?.sourceUrl)],
  ] as const;
  const known = fields.filter(([, isKnown]) => isKnown).length;
  const missing = fields.filter(([, isKnown]) => !isKnown).map(([label]) => label);
  return {
    score: Math.round((known / fields.length) * 100),
    explanation: missing.length
      ? `Заполнено ${known} из ${fields.length} полей (${Math.round((known / fields.length) * 100)}%). Не указано: ${missing.join(", ")}.`
      : `Заполнены все ${fields.length} проверяемых полей карточки.`,
  };
}

function economicsProfitability(economics?: EconomicsInput | null): {
  score: number | null;
  explanation: string;
} {
  if (!economics || validateEconomicsInput(economics)) {
    return {
      score: null,
      explanation: "Полный сохранённый расчёт экономики не найден; прибыльность не оценивается.",
    };
  }
  const result = calculateEconomics(economics);
  if (result.profit === null || result.salesMarginPercent === null) {
    return {
      score: null,
      explanation: "По сохранённым данным прибыльность рассчитать нельзя; отсутствующие суммы не заменяются нулями.",
    };
  }
  const score = Math.round(clamp(result.salesMarginPercent * 10));
  const profit = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(result.profit);
  const margin = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(result.salesMarginPercent);
  return {
    score,
    explanation: `Сохранённый расчёт: прибыль ${profit} ₽, рентабельность ${margin}%. Балл = рентабельность × 10, ограничено диапазоном 0–100; отрицательная или нулевая маржа получает 0.`,
  };
}

function riskScore(input: ProcurementPriorityInput): { score: number | null; explanation: string } {
  const allRisks = analyzeOpportunityRisks({
    opportunity: input.opportunity,
    economics: input.economics,
    scenarios: input.scenarios ?? [],
    source: input.source,
    now: input.now,
  });
  // Profit and deadline are separate weighted criteria. Keep other signals from
  // the established risk module so the priority score does not double-count them.
  const risks = allRisks.filter((risk) => risk.category !== "timing" && risk.id !== "financial-profit");
  const summary = summarizeRisk(risks);
  const score = summary.level === "low"
    ? 100
    : summary.level === "medium"
      ? 50
      : summary.level === "high"
        ? 0
        : null;
  const high = risks.filter((risk) => risk.level === "high");
  const medium = risks.filter((risk) => risk.level === "medium");
  const unknown = risks.filter((risk) => risk.level === "unknown");
  const signals = [...high, ...medium].slice(0, 3).map((risk) => risk.title);
  if (score === null) {
    return {
      score: null,
      explanation: "В модуле рисков нет достаточного числа подтверждённых сигналов для оценки уровня.",
    };
  }
  const level = summary.level === "high" ? "высокий" : summary.level === "medium" ? "средний" : "низкий";
  const signalText = signals.length ? ` Сигналы: ${signals.join(", ")}.` : "";
  const unknownText = unknown.length
    ? ` Ещё ${unknown.length} факторов неизвестны — отсутствие сведений не считается отсутствием риска.`
    : "";
  return {
    score,
    explanation: `Уровень «${level}» по существующему анализу рисков: ${high.length} высоких, ${medium.length} средних, ${unknown.length} неизвестных факторов.${signalText}${unknownText} Дедлайн и расчётная прибыль оценены отдельно.`,
  };
}

export function calculateProcurementPriority(input: ProcurementPriorityInput): ProcurementPriority {
  const now = input.now ?? new Date();
  const deadline = deadlineScore(input.opportunity.deadline, now);
  const profit = economicsProfitability(input.economics);
  const risk = riskScore({ ...input, now });
  const info = completeness(input.opportunity, input.listing);
  const fitExplanation = input.fit.suitable
    ? `Соответствие профилю ${input.fit.total ?? "не рассчитано"}%. ${input.fit.criteria
      .filter((criterion) => criterion.passed || criterion.critical)
      .map((criterion) => `${criterion.label}: ${criterion.explanation}`)
      .join(" ")}`
    : `Закупка не подходит по критическим условиям. ${input.fit.blockingReasons.join(" ") || "См. причины соответствия в карточке."}`;

  const criteria: PriorityCriterion[] = [
    { id: "fit", label: "Соответствие профилю", weight: PRIORITY_WEIGHTS.fit, score: input.fit.suitable ? input.fit.total : null, explanation: fitExplanation },
    { id: "profitability", label: "Предполагаемая прибыльность", weight: PRIORITY_WEIGHTS.profitability, score: profit.score, explanation: profit.explanation },
    { id: "risks", label: "Выявленные риски", weight: PRIORITY_WEIGHTS.risks, score: risk.score, explanation: risk.explanation },
    { id: "deadline", label: "Срок до окончания подачи", weight: PRIORITY_WEIGHTS.deadline, score: deadline.score, explanation: deadline.explanation },
    { id: "completeness", label: "Полнота информации", weight: PRIORITY_WEIGHTS.completeness, score: info.score, explanation: info.explanation },
  ];
  const missingCriteria = criteria.filter((criterion) => criterion.score === null).map((criterion) => criterion.label);
  const suitable = input.fit.suitable && input.fit.total !== null;
  const rejected = !input.fit.suitable;
  const score = !rejected && missingCriteria.length === 0
    ? Math.round(criteria.reduce((sum, criterion) => sum + (criterion.score ?? 0) * criterion.weight, 0) / 100)
    : null;
  const status = rejected ? "rejected" : score === null ? "insufficient" : "rated";
  return {
    status,
    score,
    suitable,
    criteria,
    missingCriteria,
    isPromising: status === "rated" && suitable && score !== null && score >= 70,
  };
}

export function compareProcurementPriority(a: ProcurementPriority, b: ProcurementPriority): number {
  return (b.score ?? -1) - (a.score ?? -1);
}
