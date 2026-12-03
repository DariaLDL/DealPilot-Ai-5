export const MIN_COMPARISON_COUNT = 2;
export const MAX_COMPARISON_COUNT = 5;

export type ComparisonRiskLevel = 'low' | 'medium' | 'high' | 'unknown';

export type ComparisonMetricRow = {
  id: string;
  title: string;
  score: number | null;
  risk: ComparisonRiskLevel | null;
  potentialProfit: number | null;
  revenueMarginPercent: number | null;
};

export type ComparisonHighlights = {
  score: number | null;
  risk: ComparisonRiskLevel | null;
  profit: number | null;
  margin: number | null;
};

export type ComparisonConclusion = {
  kind: 'profitable' | 'no-positive-profit' | 'no-financial-data' | 'no-suitable-opportunities';
  candidate: ComparisonMetricRow | null;
};

export function toggleComparisonSelection(current: string[], id: string, checked: boolean): string[] {
  if (!checked) return current.filter((selectedId) => selectedId !== id);
  if (current.includes(id) || current.length >= MAX_COMPARISON_COUNT) return current;
  return [...current, id];
}

export function canCompareSelection(ids: string[]): boolean {
  return ids.length >= MIN_COMPARISON_COUNT && ids.length <= MAX_COMPARISON_COUNT;
}

export function getComparisonHighlights(rows: ComparisonMetricRow[]): ComparisonHighlights {
  const maxScore = Math.max(...rows.flatMap((row) => row.score === null ? [] : [row.score]));
  const positiveProfits = rows.flatMap((row) => row.potentialProfit !== null && row.potentialProfit > 0 ? [row.potentialProfit] : []);
  const positiveMargins = rows.flatMap((row) => row.revenueMarginPercent !== null && row.revenueMarginPercent > 0 ? [row.revenueMarginPercent] : []);
  const knownAcceptableRisks = rows
    .map((row) => row.risk)
    .filter((risk): risk is 'low' | 'medium' => risk === 'low' || risk === 'medium');
  const riskRank = { low: 0, medium: 1 } as const;

  return {
    score: Number.isFinite(maxScore) ? maxScore : null,
    risk: knownAcceptableRisks.length
      ? knownAcceptableRisks.reduce((best, risk) => riskRank[risk] < riskRank[best] ? risk : best)
      : null,
    profit: positiveProfits.length ? Math.max(...positiveProfits) : null,
    margin: positiveMargins.length ? Math.max(...positiveMargins) : null,
  };
}

function riskRank(risk: ComparisonRiskLevel | null): number {
  switch (risk) {
    case 'low': return 0;
    case 'medium': return 1;
    case 'high': return 2;
    default: return 3;
  }
}

export function chooseComparisonConclusion(rows: ComparisonMetricRow[]): ComparisonConclusion {
  const suitable = rows.filter((row) => row.score !== null);
  if (!suitable.length) return { kind: 'no-suitable-opportunities', candidate: null };

  const completeFinancial = suitable.filter((row) => row.potentialProfit !== null && row.revenueMarginPercent !== null);
  const profitable = completeFinancial.filter((row) => row.potentialProfit! > 0);
  const tieBreak = (a: ComparisonMetricRow, b: ComparisonMetricRow) =>
    (b.potentialProfit ?? -Infinity) - (a.potentialProfit ?? -Infinity)
    || (b.revenueMarginPercent ?? -Infinity) - (a.revenueMarginPercent ?? -Infinity)
    || (b.score ?? -Infinity) - (a.score ?? -Infinity)
    || riskRank(a.risk) - riskRank(b.risk);

  if (profitable.length) {
    return { kind: 'profitable', candidate: [...profitable].sort(tieBreak)[0] };
  }
  if (completeFinancial.length) {
    return { kind: 'no-positive-profit', candidate: [...completeFinancial].sort(tieBreak)[0] };
  }
  return {
    kind: 'no-financial-data',
    candidate: [...suitable].sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity))[0],
  };
}
