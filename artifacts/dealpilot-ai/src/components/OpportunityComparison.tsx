import { useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  getGetDealPilotEconomicsScenariosQueryKey,
  getGetDealPilotEconomicsScenariosQueryOptions,
  getGetDealPilotFinancialAssessmentQueryKey,
  getGetDealPilotFinancialAssessmentQueryOptions,
  getGetDealPilotOpportunityEconomicsQueryKey,
  useGetDealPilotOpportunityEconomics,
  type EconomicsScenario,
  type OpportunityEconomics,
} from '@workspace/api-client-react';
import { Download, X } from 'lucide-react';
import type { Opportunity } from '@/data/opportunities';
import { readBudget } from '@/lib/budget';
import { calculateFinancialAssessment } from '@/lib/financial-assessment';
import { buildComparisonPdfDefinition, downloadComparisonPdf } from '@/lib/comparison-pdf';
import { chooseComparisonConclusion, getComparisonHighlights, type ComparisonMetricRow } from '@/lib/opportunity-comparison';
import { scoreOpportunity, type CompanyProfile } from '@/lib/scoring';
import { analyzeOpportunityRisks, summarizeRisk, type RiskLevel, type RiskSourceContext, type SavedRiskScenario } from '@/lib/risk-analysis';

export type OpportunityComparisonItem = {
  opportunity: Opportunity;
  source: RiskSourceContext;
  priceLabel?: string;
};

const money = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const percentage = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const riskLabels: Record<RiskLevel, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  unknown: 'Неизвестно — требуется проверка',
};

function priceLabel(item: OpportunityComparisonItem): string {
  if (item.priceLabel) return item.priceLabel;
  const bounds = readBudget(item.opportunity);
  if (bounds) {
    return bounds.min === bounds.max
      ? `${money.format(bounds.min)} ₽`
      : `${money.format(bounds.min)}–${money.format(bounds.max)} ₽`;
  }
  const min = item.opportunity.budgetMin;
  const max = item.opportunity.budgetMax;
  if (min != null) return `От ${money.format(min)} ₽`;
  if (max != null) return `До ${money.format(max)} ₽`;
  return 'Нет данных';
}

function riskScenarios(rows: EconomicsScenario[] | undefined): SavedRiskScenario[] {
  return (rows ?? []).map((scenario) => ({
    discountPercent: scenario.discountPercent,
    initialPrice: scenario.initialPrice,
    productCost: scenario.productCost,
    logistics: scenario.logistics,
    installation: scenario.installation,
    bankGuarantee: scenario.bankGuarantee,
    otherCosts: scenario.otherCosts,
  }));
}

function toRiskEconomics(economics: OpportunityEconomics | undefined) {
  return economics ? {
    initialPrice: economics.initialPrice,
    plannedDiscountPercent: economics.plannedDiscountPercent,
    productCost: economics.productCost,
    logistics: economics.logistics,
    installation: economics.installation,
    bankGuarantee: economics.bankGuarantee,
    otherCosts: economics.otherCosts,
  } : null;
}

function highestLabel(metric: number | null, leader: number | null) {
  return metric !== null && leader !== null && metric === leader ? 'comparison-best' : '';
}

export default function OpportunityComparison({
  items,
  profile,
  onClose,
}: {
  items: OpportunityComparisonItem[];
  profile: CompanyProfile;
  onClose: () => void;
}) {
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const economicsQuery = useGetDealPilotOpportunityEconomics({
    query: {
      queryKey: getGetDealPilotOpportunityEconomicsQueryKey(),
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  });
  const scenariosQueries = useQueries({
    queries: items.map(({ opportunity }) => getGetDealPilotEconomicsScenariosQueryOptions(opportunity.id, {
      query: { queryKey: getGetDealPilotEconomicsScenariosQueryKey(opportunity.id), staleTime: 30_000, refetchOnWindowFocus: false },
    })),
  });
  const financialQueries = useQueries({
    queries: items.map(({ opportunity }) => getGetDealPilotFinancialAssessmentQueryOptions(opportunity.id, {
      query: { queryKey: getGetDealPilotFinancialAssessmentQueryKey(opportunity.id), staleTime: 30_000, refetchOnWindowFocus: false },
    })),
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const rows = useMemo(() => items.map((item, index) => {
    const opportunity = item.opportunity;
    const breakdown = scoreOpportunity(opportunity, profile);
    const savedEconomics = economicsQuery.data?.economics.find((entry) => entry.opportunityId === opportunity.id);
    const scenariosQuery = scenariosQueries[index];
    const financialQuery = financialQueries[index];
    const savedFinancial = financialQuery.data?.scenarios.find((scenario) => scenario.scenarioType === 'base');
    const financial = savedFinancial ? calculateFinancialAssessment(savedFinancial) : null;
    const loadingRisk = economicsQuery.isLoading || scenariosQuery.isLoading;
    const risk = loadingRisk || economicsQuery.isError || scenariosQuery.isError
      ? null
      : summarizeRisk(analyzeOpportunityRisks({
        opportunity,
        economics: toRiskEconomics(savedEconomics),
        scenarios: riskScenarios(scenariosQuery.data?.scenarios),
        source: item.source,
      })).level;

    return {
      item,
      breakdown,
      score: breakdown.total,
      risk,
      financial,
      financialLoading: financialQuery.isLoading,
      financialError: financialQuery.isError,
    };
  }), [items, profile, economicsQuery.data, economicsQuery.isLoading, economicsQuery.isError, scenariosQueries, financialQueries]);

  const metricRows: ComparisonMetricRow[] = rows.map((row) => ({
    id: row.item.opportunity.id,
    title: row.item.opportunity.title,
    score: row.score,
    risk: row.risk,
    potentialProfit: row.financial?.potentialProfit ?? null,
    revenueMarginPercent: row.financial?.revenueMarginPercent ?? null,
  }));
  const highlights = getComparisonHighlights(metricRows);
  const conclusion = chooseComparisonConclusion(metricRows);
  const hasLoading = economicsQuery.isLoading || scenariosQueries.some((query) => query.isLoading) || financialQueries.some((query) => query.isLoading);
  const hasError = economicsQuery.isError || scenariosQueries.some((query) => query.isError) || financialQueries.some((query) => query.isError);
  const winner = conclusion.candidate
    ? rows.find((row) => row.item.opportunity.id === conclusion.candidate?.id)
    : null;

  function renderScore(row: typeof rows[number]) {
    return row.score === null ? 'Не подходит' : `${percentage.format(row.score)}%`;
  }

  function renderRisk(row: typeof rows[number]) {
    if (economicsQuery.isLoading || scenariosQueries[rows.indexOf(row)]?.isLoading) return 'Загрузка…';
    if (economicsQuery.isError || scenariosQueries[rows.indexOf(row)]?.isError) return 'Не удалось загрузить';
    return row.risk === null ? 'Нет данных' : riskLabels[row.risk];
  }

  function renderFinancial(row: typeof rows[number], field: 'potentialProfit' | 'revenueMarginPercent') {
    if (row.financialLoading) return 'Загрузка…';
    if (row.financialError) return 'Не удалось загрузить';
    const value = row.financial?.[field] ?? null;
    if (value === null) return 'Нет данных';
    return field === 'potentialProfit' ? `${money.format(value)} ₽` : `${percentage.format(value)}%`;
  }

  function formatDeadline(row: typeof rows[number]) {
    return row.item.opportunity.deadline
      ? row.item.opportunity.deadline.split('-').reverse().join('.')
      : 'Нет данных';
  }

  const reportRows = rows.map((row) => ({
    title: row.item.opportunity.title || 'Нет данных',
    buyer: row.item.opportunity.buyer || 'Нет данных',
    price: priceLabel(row.item),
    deadline: formatDeadline(row),
    score: renderScore(row),
    risk: renderRisk(row),
    potentialProfit: renderFinancial(row, 'potentialProfit'),
    profitability: renderFinancial(row, 'revenueMarginPercent'),
  }));

  function cellClass(row: typeof rows[number], field: 'score' | 'risk' | 'potentialProfit' | 'revenueMarginPercent') {
    if (field === 'score') return highestLabel(row.score, highlights.score);
    if (field === 'risk') return row.risk !== null && row.risk === highlights.risk ? 'comparison-best' : '';
    if (field === 'potentialProfit') return highestLabel(row.financial?.potentialProfit ?? null, highlights.profit);
    return highestLabel(row.financial?.revenueMarginPercent ?? null, highlights.margin);
  }

  function conclusionText() {
    if (hasLoading) return 'Загружаем оценки соответствия, рисков и сохранённую финансовую оценку.';
    if (!winner || !conclusion.candidate) {
      return 'У выбранных закупок нет числового соответствия профилю, поэтому определить наиболее привлекательную по этим данным нельзя.';
    }
    const title = `«${winner.item.opportunity.title}»`;
    const score = winner.score === null ? 'Не подходит' : `${percentage.format(winner.score)}%`;
    const risk = winner.risk === null ? 'не удалось определить' : riskLabels[winner.risk];
    if (conclusion.kind === 'profitable') {
      return `По заполненным данным привлекательнее выглядит ${title}: потенциальная прибыль ${money.format(winner.financial!.potentialProfit!)} ₽, рентабельность ${percentage.format(winner.financial!.revenueMarginPercent!)}%, соответствие ${score}, риск — ${risk}. Закупки без полного расчёта не сравнивались по финансовому результату.`;
    }
    if (conclusion.kind === 'no-positive-profit') {
      return `Положительной потенциальной прибыли среди полностью рассчитанных закупок нет. Наибольшая расчётная прибыль у ${title}: ${money.format(winner.financial!.potentialProfit!)} ₽; соответствие ${score}, риск — ${risk}. Это не рекомендация участвовать.`;
    }
    if (conclusion.kind === 'no-financial-data') {
      return `Финансовых данных недостаточно, чтобы назвать самый выгодный вариант. По соответствию профилю лидирует ${title} (${score}); потенциальная прибыль не рассчитана, риск — ${risk}.`;
    }
    return 'Ни одна выбранная закупка не имеет числового соответствия профилю компании.';
  }

  async function onDownloadPdf() {
    if (hasLoading || pdfDownloading) return;
    setPdfDownloading(true);
    setPdfError('');
    try {
      const report = buildComparisonPdfDefinition(reportRows, conclusionText());
      const filename = `dealpilot-ai-sravnenie-${new Date().toISOString().slice(0, 10)}.pdf`;
      await downloadComparisonPdf(report, filename);
    } catch {
      setPdfError('Не удалось сформировать PDF. Повторите попытку.');
    } finally {
      setPdfDownloading(false);
    }
  }

  return <div className="comparison-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} data-testid="opportunity-comparison-overlay">
    <section className="comparison-dialog" role="dialog" aria-modal="true" aria-labelledby="comparison-title">
      <div className="comparison-heading">
        <div><span className="mini-label">СРАВНЕНИЕ ЗАКУПОК</span><h2 id="comparison-title">Сравнить выбранные</h2><p>{items.length} закупки · расчёт по текущему профилю компании</p></div>
        <div className="comparison-heading-actions">
          <button type="button" className="button-secondary comparison-pdf-button" onClick={() => void onDownloadPdf()} disabled={hasLoading || pdfDownloading} aria-busy={pdfDownloading} data-testid="download-comparison-pdf">
            <Download size={14} />{pdfDownloading ? 'Формируем PDF…' : 'Скачать PDF'}
          </button>
          <button type="button" className="icon-button" aria-label="Закрыть сравнение" onClick={onClose} data-testid="button-close-comparison"><X size={18} /></button>
        </div>
      </div>

      <div className="comparison-summary" data-testid="comparison-conclusion">
        <strong>{hasLoading ? 'Подготовка сравнения' : conclusion.kind === 'profitable' ? 'Наиболее привлекательная по введённым данным' : 'Вывод по выбранным закупкам'}</strong>
        <p>{conclusionText()}</p>
      </div>
      {hasError && <p className="comparison-error" role="alert">Часть сохранённых данных не удалось загрузить. Для таких ячеек показана ошибка; повторно откройте сравнение после проверки соединения.</p>}
      {pdfError && <p className="comparison-error" role="alert" data-testid="comparison-pdf-error">{pdfError}</p>}

      <div className="comparison-table-wrap" role="region" aria-label="Сравнительная таблица закупок с горизонтальной прокруткой" tabIndex={0}>
        <table className="comparison-table" data-testid="comparison-table">
          <thead><tr><th scope="col">Показатель</th>{items.map((item, index) => <th scope="col" key={item.opportunity.id}>Закупка {index + 1}</th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">Название закупки</th>{rows.map((row) => <td key={row.item.opportunity.id} className="comparison-title-cell" data-testid={`comparison-title-${row.item.opportunity.id}`}>{row.item.opportunity.title}</td>)}</tr>
            <tr><th scope="row">Заказчик</th>{rows.map((row) => <td key={row.item.opportunity.id}>{row.item.opportunity.buyer}</td>)}</tr>
            <tr><th scope="row">Цена закупки</th>{rows.map((row) => <td key={row.item.opportunity.id}>{priceLabel(row.item)}</td>)}</tr>
            <tr><th scope="row">Срок подачи заявки</th>{rows.map((row) => <td key={row.item.opportunity.id}>{formatDeadline(row)}</td>)}</tr>
            <tr><th scope="row">Соответствие профилю</th>{rows.map((row) => <td key={row.item.opportunity.id} className={cellClass(row, 'score')} data-testid={`comparison-score-${row.item.opportunity.id}`}>{renderScore(row)}</td>)}</tr>
            <tr><th scope="row">Уровень риска</th>{rows.map((row) => <td key={row.item.opportunity.id} className={cellClass(row, 'risk')} data-testid={`comparison-risk-${row.item.opportunity.id}`}>{renderRisk(row)}</td>)}</tr>
            <tr><th scope="row">Потенциальная прибыль</th>{rows.map((row) => <td key={row.item.opportunity.id} className={cellClass(row, 'potentialProfit')} data-testid={`comparison-profit-${row.item.opportunity.id}`}>{renderFinancial(row, 'potentialProfit')}</td>)}</tr>
            <tr><th scope="row">Рентабельность</th>{rows.map((row) => <td key={row.item.opportunity.id} className={cellClass(row, 'revenueMarginPercent')} data-testid={`comparison-margin-${row.item.opportunity.id}`}>{renderFinancial(row, 'revenueMarginPercent')}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="comparison-legend">Зелёным отмечены лучшие известные значения соответствия, допустимого уровня риска, положительной прибыли и рентабельности. «Нет данных» не считается преимуществом. Сравнение не заменяет проверку первоисточника и условий закупки.</p>
    </section>
  </div>;
}
