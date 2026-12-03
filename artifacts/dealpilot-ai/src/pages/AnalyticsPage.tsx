import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { ArrowRight, BarChart3, Database, RefreshCw } from 'lucide-react';
import {
  getGetDealPilotFinancialAssessmentsQueryKey,
  getGetDealPilotOpportunityEconomicsQueryKey,
  useGetDealPilotFinancialAssessments,
  useGetDealPilotOpportunityEconomics,
  useGetImportedProcurements,
} from '@workspace/api-client-react';
import { opportunities, type Opportunity } from '../data/opportunities';
import { readBudget } from '../lib/budget';
import { calculateEconomics, validateEconomicsInput, type EconomicsInput } from '../lib/economics';
import { toImportedOpportunity } from '../lib/imported-opportunities';
import { analyzeOpportunityRisks, summarizeRisk, type RiskLevel } from '../lib/risk-analysis';
import { scoreOpportunity, type CompanyProfile } from '../lib/scoring';
import {
  completedAssessmentProfit,
  completedForecastProfit,
  summarizeAnalytics,
  type AnalyticsRecord,
  type AnalyticsSourceFilter,
} from '../lib/analytics';
import './analytics.css';

const money = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const rub = (amount: number) => `${money.format(amount)} ₽`;
const sourceLabels = { demo: 'Демо', real: 'Реальные', test: 'Тестовые CSV' } as const;
const riskLabels: Record<RiskLevel, string> = { high: 'Высокий', medium: 'Средний', low: 'Низкий', unknown: 'Неизвестен' };

function scoreOf(opportunity: Opportunity, profile: CompanyProfile) {
  return scoreOpportunity(opportunity, profile).total;
}

function riskOf(
  opportunity: Opportunity,
  source: Parameters<typeof analyzeOpportunityRisks>[0]['source'],
  economics: EconomicsInput | null,
  now: Date,
): RiskLevel {
  return summarizeRisk(analyzeOpportunityRisks({ opportunity, source, economics, now })).level;
}

function asEconomics(input: {
  initialPrice: number | null;
  plannedDiscountPercent: number;
  productCost: number | null;
  logistics: number | null;
  installation: number | null;
  bankGuarantee: number | null;
  otherCosts: number | null;
}): EconomicsInput {
  return input;
}

function DistributionChart({
  title,
  subtitle,
  items,
  testId,
  tone = 'default',
}: {
  title: string;
  subtitle: string;
  items: Array<{ label: string; value: number; tone?: string }>;
  testId: string;
  tone?: 'default' | 'risk' | 'fit';
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  const total = items.reduce((sum, item) => sum + item.value, 0);
  return <section className="analytics-chart-card" data-testid={testId}>
    <div className="analytics-chart-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><span>{total}</span></div>
    {items.length === 0 || total === 0
      ? <div className="analytics-chart-empty">Нет данных для выбранных условий.</div>
      : <div className="analytics-bars" role="list">
        {items.map((item) => <div className="analytics-bar-row" role="listitem" key={item.label} data-testid={`${testId}-${item.label}`}>
          <div className="analytics-bar-label"><span>{item.label}</span><strong>{item.value}</strong></div>
          <div className="analytics-bar-track" role="img" aria-label={`${item.label}: ${item.value} закупок`}>
            <span className={`analytics-bar-fill ${tone === 'risk' ? `bar-risk-${item.tone}` : tone === 'fit' ? `bar-fit-${item.tone}` : ''}`} style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </div>)}
      </div>}
  </section>;
}

function AnalyticsLoading() {
  return <div className="analytics-state" role="status"><RefreshCw size={18} className="analytics-spin" /> Загружаем закупки и сохранённые расчёты…</div>;
}

export default function AnalyticsPage({ profile }: { profile: CompanyProfile }) {
  const importedQuery = useGetImportedProcurements();
  const financialAssessmentQuery = useGetDealPilotFinancialAssessments({
    query: { queryKey: getGetDealPilotFinancialAssessmentsQueryKey(), staleTime: 30_000, refetchOnWindowFocus: true },
  });
  const economicsQuery = useGetDealPilotOpportunityEconomics({
    query: { queryKey: getGetDealPilotOpportunityEconomicsQueryKey(), staleTime: 30_000, refetchOnWindowFocus: true },
  });
  const [source, setSource] = useState<AnalyticsSourceFilter>('all');
  const [industry, setIndustry] = useState('');
  const [calculationDate] = useState(() => new Date());
  const imported = importedQuery.data?.opportunities ?? [];
  const assessmentRows = financialAssessmentQuery.data?.scenarios ?? [];
  const economicsRows = economicsQuery.data?.economics ?? [];
  const economicsById = useMemo(() => new Map(economicsRows.map((item) => [item.opportunityId, asEconomics(item)])), [economicsRows]);
  const assessmentIds = useMemo(() => new Set(assessmentRows.map((item) => item.opportunityId)), [assessmentRows]);
  const baseAssessments = useMemo(() => new Map(
    assessmentRows.filter((item) => item.scenarioType === 'base').map((item) => [item.opportunityId, item]),
  ), [assessmentRows]);

  const records = useMemo<AnalyticsRecord[]>(() => {
    const profitFor = (id: string, economics: EconomicsInput | null) => assessmentIds.has(id)
      ? completedAssessmentProfit(baseAssessments.get(id))
      : completedForecastProfit(economics);
    const demoRecords: AnalyticsRecord[] = opportunities.map((opportunity) => {
      const economics = economicsById.get(opportunity.id) ?? null;
      const validEconomics = economics && validateEconomicsInput(economics) === null ? economics : null;
      return {
        id: opportunity.id,
        source: 'demo',
        industry: opportunity.industry,
        score: scoreOf(opportunity, profile),
        budget: readBudget(opportunity),
        riskLevel: riskOf(opportunity, { kind: 'demo' }, validEconomics, calculationDate),
        forecastProfit: profitFor(opportunity.id, validEconomics),
      };
    });
    const importedRecords: AnalyticsRecord[] = imported.map((item) => {
      const opportunity = toImportedOpportunity(item);
      const economics = economicsById.get(opportunity.id) ?? null;
      const validEconomics = economics && validateEconomicsInput(economics) === null ? economics : null;
      const sourceType = item.isTest ? 'test' : 'real';
      const sourceContext = {
        kind: item.isTest ? 'test-import' as const : 'user-import' as const,
        sourceUrl: item.sourceUrl,
        receivedAt: item.receivedAt ?? item.importedAt,
        sourceVerified: false,
        statusVerified: false,
      };
      return {
        id: opportunity.id,
        source: sourceType,
        industry: item.industry,
        score: scoreOf(opportunity, profile),
        budget: readBudget(opportunity),
        riskLevel: riskOf(opportunity, sourceContext, validEconomics, calculationDate),
        forecastProfit: profitFor(opportunity.id, validEconomics),
      };
    });
    return [...demoRecords, ...importedRecords];
  }, [assessmentIds, baseAssessments, calculationDate, economicsById, imported, profile]);

  const summary = useMemo(() => summarizeAnalytics(records, source, industry), [records, source, industry]);
  const industryOptions = useMemo(
    () => [...new Set(records.map((record) => record.industry.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')),
    [records],
  );
  const totalSources = useMemo(() => summarizeAnalytics(records).sourceCounts, [records]);
  const loading = importedQuery.isLoading || economicsQuery.isLoading || financialAssessmentQuery.isLoading;
  const error = importedQuery.isError || economicsQuery.isError || financialAssessmentQuery.isError;
  const retry = () => {
    if (importedQuery.isError) void importedQuery.refetch();
    if (economicsQuery.isError) void economicsQuery.refetch();
    if (financialAssessmentQuery.isError) void financialAssessmentQuery.refetch();
  };
  const budgetLabel = summary.knownBudgetCount === 0
    ? 'Нет данных'
    : summary.budgetMinTotal === summary.budgetMaxTotal
      ? rub(summary.budgetMinTotal)
      : `${rub(summary.budgetMinTotal)} – ${rub(summary.budgetMaxTotal)}`;
  const profitLabel = summary.forecastProfitTotal === null ? 'Нет данных' : rub(summary.forecastProfitTotal);

  if (loading) return <div className="analytics-page page-enter"><AnalyticsLoading /></div>;
  if (error) return <div className="analytics-page page-enter">
    <section className="analytics-error" role="alert"><Database size={20} /><div><h1>Не удалось загрузить данные аналитики</h1><p>Проверьте соединение с хранилищем закупок и финансовых расчётов.</p><button type="button" onClick={retry}>Повторить загрузку</button></div></section>
  </div>;

  return <div className="analytics-page page-enter">
    <header className="analytics-page-heading">
      <div>
        <div className="overline"><span className="overline-mark" /> СВОДКА ПО ДАННЫМ ПРОЕКТА</div>
        <h1 className="page-title font-display">Аналитика<span className="title-period">.</span></h1>
        <p className="page-subtitle">Закупки, соответствие и сохранённая экономика — только по данным DealPilot.</p>
      </div>
      <div className="analytics-heading-icon"><BarChart3 size={19} /><span>Актуальный срез</span></div>
    </header>

    <aside className="analytics-source-note" aria-label="Разделение источников">
      <Database size={17} />
      <div>
        <strong>Источники отображаются отдельно</strong>
        <p>Демо — вымышленные записи; реальные — загружены пользователем и автоматически не проверены; тестовые CSV не считаются реальными.</p>
      </div>
      <div className="analytics-source-counts">
        {(['demo', 'real', 'test'] as const).map((kind) => <span key={kind}><b>{sourceLabels[kind]}</b>{totalSources[kind]}</span>)}
      </div>
    </aside>

    <section className="analytics-filters" aria-label="Фильтры аналитики">
      <label><span>Источник данных</span><select value={source} onChange={(event) => setSource(event.target.value as AnalyticsSourceFilter)} data-testid="analytics-source-filter">
        <option value="all">Все источники</option>
        <option value="demo">Демонстрационные закупки</option>
        <option value="real">Реальные закупки</option>
        <option value="test">Тестовые CSV отдельно</option>
      </select></label>
      <label><span>Отрасль</span><select value={industry} onChange={(event) => setIndustry(event.target.value)} data-testid="analytics-industry-filter">
        <option value="">Все отрасли</option>
        {industryOptions.map((option) => <option key={option} value={option}>{option}</option>)}
      </select></label>
      <span className="analytics-filter-result" aria-live="polite">Показано: <strong>{summary.total}</strong></span>
    </section>

    <section className="analytics-kpis" aria-label="Основные показатели">
      <article className="analytics-kpi" data-testid="analytics-total">
        <span>Всего закупок</span><strong>{summary.total}</strong><small>по выбранным источникам и отрасли</small>
      </article>
      <article className="analytics-kpi" data-testid="analytics-known-budget">
        <span>Сумма известных бюджетов</span><strong className="analytics-kpi-money">{budgetLabel}</strong>
        <small>{summary.knownBudgetCount} с известной ценой или диапазоном · {summary.unknownBudgetCount} неизвестно</small>
      </article>
      <article className="analytics-kpi" data-testid="analytics-high-fit">
        <span>Соответствие от 70%</span><strong>{summary.highFitCount}</strong><small>закупок с баллом 70% и выше</small>
      </article>
      <article className="analytics-kpi analytics-kpi-risk" data-testid="analytics-risk-counts">
        <span>Уровень риска</span>
        <div className="analytics-risk-counts">
          {(['high', 'medium', 'low', 'unknown'] as const).map((level) => <span className={`analytics-risk-count risk-${level}`} key={level}><b>{summary.riskCounts[level]}</b>{riskLabels[level]}</span>)}
        </div>
        <small>по действующим правилам оценки рисков</small>
      </article>
      <article className="analytics-kpi" data-testid="analytics-forecast-profit">
        <span>Суммарная прогнозная прибыль</span>
        <strong className={`analytics-kpi-money ${summary.forecastProfitTotal !== null && summary.forecastProfitTotal < 0 ? 'is-loss' : ''}`}>{profitLabel}</strong>
        <small>{summary.completedFinanceCount} полных базовых расчётов · план, не гарантия</small>
      </article>
    </section>

    {summary.total === 0
      ? <section className="analytics-empty" data-testid="analytics-empty">
        <div className="analytics-empty-icon"><BarChart3 size={20} /></div>
        <h2>Нет закупок для выбранных фильтров</h2>
        <p>{records.length === 0 ? 'Добавьте закупки или импортируйте CSV — показатели появятся после загрузки данных.' : 'Измените источник или отрасль, чтобы посмотреть другие записи.'}</p>
        {records.length > 0
          ? <button type="button" className="button-secondary" onClick={() => { setSource('all'); setIndustry(''); }}>Сбросить фильтры</button>
          : <Link href="/import" className="button-secondary">Перейти к импорту <ArrowRight size={14} /></Link>}
      </section>
      : <>
        <div className="analytics-chart-grid">
          <DistributionChart
            title="Закупки по отраслям"
            subtitle="Количество записей по указанной категории"
            items={summary.industryDistribution}
            testId="analytics-industry-chart"
          />
          <DistributionChart
            title="Закупки по уровню риска"
            subtitle="Риск по существующим правилам анализа"
            items={(['high', 'medium', 'low', 'unknown'] as const).map((level) => ({ label: riskLabels[level], value: summary.riskCounts[level], tone: level }))}
            testId="analytics-risk-chart"
            tone="risk"
          />
          <DistributionChart
            title="Соответствие профилю компании"
            subtitle="Действующий балл подбора; «Не подходит» — отказ по критериям"
            items={summary.fitDistribution.map((item, index) => ({ ...item, tone: ['rejected', 'low', 'medium', 'high'][index] }))}
            testId="analytics-fit-chart"
            tone="fit"
          />
        </div>
        <p className="analytics-method-note">Сумма бюджета учитывает известные значения в ₽ и показывает диапазон, если он указан; иностранные валюты не пересчитываются. Прибыль берётся из полного базового сценария «Финансовой оценки»; если его для закупки ещё нет — из полной «Экономики закупки». Неполный базовый сценарий не подменяется старым расчётом, а неизвестные цены и расходы не считаются нулём. Демонстрационные записи получают высокий риск из-за вымышленного источника, а не из-за проверки реальных условий закупки.</p>
      </>}
  </div>;
}
