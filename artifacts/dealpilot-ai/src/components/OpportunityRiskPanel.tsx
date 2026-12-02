import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetDealPilotOpportunityRiskChecklistQueryKey,
  getGetDealPilotOpportunityEconomicsQueryKey,
  useGetDealPilotEconomicsScenarios,
  useGetDealPilotOpportunityEconomics,
  useGetDealPilotOpportunityRiskChecklist,
  useSaveDealPilotOpportunityRiskChecklist,
  type EconomicsScenario,
  type OpportunityEconomics,
  type OpportunityRiskChecklist,
  type OpportunityRiskChecklistInput,
} from '@workspace/api-client-react';
import { AlertTriangle, Check, CircleHelp, ShieldCheck } from 'lucide-react';
import type { Opportunity } from '@/data/opportunities';
import { RISK_CHECKLIST, analyzeOpportunityRisks, summarizeRisk, type RiskLevel, type RiskSourceContext } from '@/lib/risk-analysis';

const levelLabel: Record<RiskLevel, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  unknown: 'Неизвестно — требуется проверка',
};

const levelIcon = (level: RiskLevel) => level === 'high'
  ? <AlertTriangle size={16} />
  : level === 'unknown'
    ? <CircleHelp size={16} />
    : <ShieldCheck size={16} />;

function toRiskScenario(scenario: EconomicsScenario) {
  return {
    discountPercent: scenario.discountPercent,
    initialPrice: scenario.initialPrice,
    productCost: scenario.productCost,
    logistics: scenario.logistics,
    installation: scenario.installation,
    bankGuarantee: scenario.bankGuarantee,
    otherCosts: scenario.otherCosts,
  };
}

export default function OpportunityRiskPanel({
  opportunity,
  source,
}: {
  opportunity: Opportunity;
  source: RiskSourceContext;
}) {
  const queryClient = useQueryClient();
  const economicsQuery = useGetDealPilotOpportunityEconomics({
    query: { queryKey: getGetDealPilotOpportunityEconomicsQueryKey(), staleTime: 30_000, refetchOnWindowFocus: false },
  });
  const scenariosQuery = useGetDealPilotEconomicsScenarios(opportunity.id);
  const checklistQuery = useGetDealPilotOpportunityRiskChecklist(opportunity.id);
  const saveChecklist = useSaveDealPilotOpportunityRiskChecklist();

  const savedEconomics = economicsQuery.data?.economics.find((item) => item.opportunityId === opportunity.id);
  const economics = savedEconomics ? {
    initialPrice: savedEconomics.initialPrice,
    plannedDiscountPercent: savedEconomics.plannedDiscountPercent,
    productCost: savedEconomics.productCost,
    logistics: savedEconomics.logistics,
    installation: savedEconomics.installation,
    bankGuarantee: savedEconomics.bankGuarantee,
    otherCosts: savedEconomics.otherCosts,
  } : null;
  const risks = useMemo(() => analyzeOpportunityRisks({
    opportunity,
    economics,
    scenarios: scenariosQuery.data?.scenarios.map(toRiskScenario) ?? [],
    source,
  }), [opportunity, economics, scenariosQuery.data?.scenarios, source]);
  const summary = useMemo(() => summarizeRisk(risks), [risks]);
  const checked = checklistQuery.data?.checkedItemIds ?? [];

  const toggleChecklist = (itemId: OpportunityRiskChecklistInput['checkedItemIds'][number], checkedNow: boolean) => {
    const checkedItemIds = checkedNow
      ? [...new Set([...checked, itemId])]
      : checked.filter((item) => item !== itemId);
    saveChecklist.reset();
    saveChecklist.mutate({ opportunityId: opportunity.id, data: { checkedItemIds } }, {
      onSuccess: (result: OpportunityRiskChecklist) => {
        queryClient.setQueryData(
          getGetDealPilotOpportunityRiskChecklistQueryKey(opportunity.id),
          result,
        );
      },
    });
  };

  return <section className="risk-panel" aria-labelledby="risk-title" data-testid="opportunity-risk-panel">
    <div className="risk-heading">
      <div>
        <h3 id="risk-title">Анализ рисков закупки</h3>
        <p>Правила используют сохранённую экономику, сценарии и доступные сведения карточки.</p>
      </div>
      <span className={`risk-overall risk-overall-${summary.level}`} data-testid="risk-overall">
        {levelIcon(summary.level)}
        <span><small>ОБЩИЙ РИСК</small><strong>{levelLabel[summary.level]}</strong></span>
      </span>
    </div>

    {(economicsQuery.isLoading || scenariosQuery.isLoading || checklistQuery.isLoading) && <p className="risk-inline-status" role="status">Загружаем сохранённые расчёты и чек-лист…</p>}
    {(economicsQuery.isError || scenariosQuery.isError || checklistQuery.isError) && <div className="risk-error" role="alert">Не все сохранённые данные удалось загрузить. Повторите открытие вкладки или обновите страницу.</div>}

    <div className="risk-recommendation" data-testid="risk-recommendation">
      <span>Итоговая рекомендация</span>
      <strong>{summary.recommendation}</strong>
      <small>Это первичная автоматическая проверка, а не юридическое заключение и не подтверждение возможности участия.</small>
    </div>

    <section className="risk-critical" aria-labelledby="risk-critical-title">
      <h4 id="risk-critical-title">Критические факторы</h4>
      {summary.criticalFactors.length > 0
        ? <ul>{summary.criticalFactors.map((risk) => <li key={risk.id}><strong>{risk.title}</strong><span>{risk.explanation}</span></li>)}</ul>
        : <p>Подтверждённых критических факторов по доступным данным не найдено. Неизвестные условия перечислены отдельно и не считаются отсутствующими.</p>}
      {summary.unknownFactors.length > 0 && <p className="risk-unknown-note">Неизвестно — требуется проверка: {summary.unknownFactors.length} условий. Это не означает, что риска нет.</p>}
    </section>

    <div className="risk-section-heading"><h4>Факторы по категориям</h4><span>{risks.length} проверок</span></div>
    <div className="risk-list" data-testid="risk-list">
      {risks.map((risk) => <article className={`risk-card risk-card-${risk.level}`} key={risk.id} data-testid={`risk-${risk.id}`}>
        <div className="risk-card-title">
          <div><span className="risk-category">{risk.category === 'financial' ? 'Финансы' : risk.category === 'timing' ? 'Сроки' : risk.category === 'requirements' ? 'Требования' : 'Данные'}</span><h5>{risk.title}</h5></div>
          <span className={`risk-level risk-level-${risk.level}`}>{levelIcon(risk.level)}{levelLabel[risk.level]}</span>
        </div>
        <p>{risk.explanation}</p>
        <div className="risk-action"><strong>Что сделать</strong><span>{risk.recommendation}</span></div>
      </article>)}
    </div>

    <section className="risk-checklist" aria-labelledby="risk-checklist-title">
      <div className="risk-section-heading">
        <div><h4 id="risk-checklist-title">Чек-лист проверки</h4><p>Отметки сохраняются отдельно для этой закупки.</p></div>
        <span className="risk-check-progress" data-testid="risk-check-progress">{checked.length} / {RISK_CHECKLIST.length}</span>
      </div>
      <div className="risk-check-items">
        {RISK_CHECKLIST.map((item) => <label key={item.id} className={`risk-check-item ${checked.includes(item.id) ? 'is-checked' : ''}`}>
          <input
            type="checkbox"
            checked={checked.includes(item.id)}
            onChange={(event) => toggleChecklist(item.id, event.target.checked)}
            disabled={saveChecklist.isPending || checklistQuery.isLoading || checklistQuery.isError}
            data-testid={`risk-check-${item.id}`}
          />
          <span className="risk-check-mark"><Check size={12} /></span>
          <span>{item.label}</span>
        </label>)}
      </div>
      {saveChecklist.isPending && <p className="risk-inline-status" role="status">Сохраняем отметку…</p>}
      {saveChecklist.isError && <div className="risk-error" role="alert">Не удалось сохранить чек-лист. Попробуйте изменить отметку ещё раз.</div>}
      {checklistQuery.data?.updatedAt && <p className="risk-updated">Сохранено: {new Date(checklistQuery.data.updatedAt).toLocaleString('ru-RU')}</p>}
    </section>

    <p className="risk-disclaimer">Правила не читают вложенные документы и не проверяют первоисточники в реальном времени. Числовые пороги указаны как внутренние ориентиры DealPilot, а не как нормативные или юридические критерии. Отсутствие сведений отображается как «Неизвестно — требуется проверка».</p>
  </section>;
}
