import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetDealPilotFinancialAssessmentQueryKey,
  useGetDealPilotFinancialAssessment,
  useSaveDealPilotFinancialAssessment,
} from '@workspace/api-client-react';
import {
  blankFinancialScenario,
  calculateFinancialAssessment,
  FINANCIAL_SCENARIO_TYPES,
  MAX_FINANCIAL_AMOUNT,
  validateFinancialAssessment,
  type FinancialScenarioInput,
  type FinancialScenarioType,
} from '@/lib/financial-assessment';

const labels: Record<FinancialScenarioType, string> = {
  base: 'Базовый',
  optimistic: 'Оптимистичный',
  pessimistic: 'Пессимистичный',
};

const amountFields: Array<[keyof Omit<FinancialScenarioInput, 'scenarioType'>, string]> = [
  ['plannedPrice', 'Планируемая цена предложения'],
  ['executionCost', 'Себестоимость исполнения'],
  ['logistics', 'Логистика'],
  ['otherCosts', 'Прочие расходы'],
  ['bidSecurity', 'Обеспечение заявки'],
  ['contractSecurity', 'Обеспечение исполнения контракта'],
  ['bankGuaranteeCost', 'Стоимость банковской гарантии'],
];

const money = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const rub = (value: number | null) => value === null ? 'Неизвестно' : `${money.format(value)} ₽`;
const percentage = (value: number | null) => value === null ? 'Неизвестно' : `${money.format(value)}%`;

function newScenarioSet(initialPrice: number | null): FinancialScenarioInput[] {
  return FINANCIAL_SCENARIO_TYPES.map((scenarioType) => blankFinancialScenario(scenarioType, initialPrice));
}

function sameScenario(a: FinancialScenarioInput, b: FinancialScenarioInput | undefined): boolean {
  return !!b && amountFields.every(([field]) => a[field] === b[field]);
}

export default function FinancialAssessmentPanel({
  opportunityId,
  initialPrice,
}: {
  opportunityId: string;
  initialPrice: number | null;
}) {
  const queryClient = useQueryClient();
  const queryKey = getGetDealPilotFinancialAssessmentQueryKey(opportunityId);
  const query = useGetDealPilotFinancialAssessment(opportunityId, {
    query: { queryKey, staleTime: 30_000, refetchOnWindowFocus: false },
  });
  const save = useSaveDealPilotFinancialAssessment();
  const [scenarios, setScenarios] = useState<FinancialScenarioInput[]>(() => newScenarioSet(initialPrice));
  const [selectedType, setSelectedType] = useState<FinancialScenarioType>('base');
  const [loaded, setLoaded] = useState(false);
  const [savedMessage, setSavedMessage] = useState(false);

  useEffect(() => {
    if (!query.data) return;
    const saved = new Map(query.data.scenarios.map((scenario) => [scenario.scenarioType, scenario]));
    setScenarios(FINANCIAL_SCENARIO_TYPES.map((scenarioType) => {
      const scenario = saved.get(scenarioType);
      return scenario
        ? {
          scenarioType,
          plannedPrice: scenario.plannedPrice,
          executionCost: scenario.executionCost,
          logistics: scenario.logistics,
          otherCosts: scenario.otherCosts,
          bidSecurity: scenario.bidSecurity,
          contractSecurity: scenario.contractSecurity,
          bankGuaranteeCost: scenario.bankGuaranteeCost,
        }
        : blankFinancialScenario(scenarioType, initialPrice);
    }));
    setLoaded(true);
  }, [query.data, initialPrice]);

  const savedByType = useMemo(
    () => new Map(query.data?.scenarios.map((scenario) => [scenario.scenarioType, scenario]) ?? []),
    [query.data],
  );
  const isDirty = !loaded || scenarios.some((scenario) => !sameScenario(scenario, savedByType.get(scenario.scenarioType)));
  const validationError = validateFinancialAssessment(scenarios);
  const current = scenarios.find((scenario) => scenario.scenarioType === selectedType)
    ?? blankFinancialScenario(selectedType, initialPrice);
  const currentResult = calculateFinancialAssessment(current);
  const comparison = scenarios.map((scenario) => ({
    scenario,
    result: calculateFinancialAssessment(scenario),
  }));
  const hasSavedAssessment = query.data?.scenarios.length === FINANCIAL_SCENARIO_TYPES.length;

  function updateAmount(field: keyof Omit<FinancialScenarioInput, 'scenarioType'>, rawValue: string) {
    save.reset();
    setSavedMessage(false);
    setScenarios((currentScenarios) => currentScenarios.map((scenario) => scenario.scenarioType === selectedType
      ? { ...scenario, [field]: rawValue === '' ? null : Number(rawValue) }
      : scenario));
  }

  function saveAssessment() {
    if (!loaded || validationError) return;
    setSavedMessage(false);
    save.mutate({ opportunityId, data: { scenarios } }, {
      onSuccess: (saved) => {
        queryClient.setQueryData(queryKey, saved);
        void queryClient.invalidateQueries({ queryKey });
        setSavedMessage(true);
      },
    });
  }

  return <section className="financial-assessment-panel" aria-labelledby="financial-assessment-title" data-testid="financial-assessment-panel">
    <div className="financial-assessment-heading">
      <div>
        <h3 id="financial-assessment-title">Финансовая оценка закупки</h3>
        <p>Плановый расчёт на введённых вами суммах для этой закупки.</p>
      </div>
      {hasSavedAssessment && <span className="economics-saved-mark">Сохранено для закупки</span>}
    </div>

    {query.isLoading && <p className="economics-inline-message" role="status">Загружаем сохранённые сценарии…</p>}
    {query.isError && <div className="economics-error" role="alert">Не удалось загрузить расчёт. <button type="button" onClick={() => void query.refetch()}>Повторить</button></div>}
    {!hasSavedAssessment && initialPrice !== null
      ? <p className="financial-assessment-note">Цена предложения первоначально подставлена из известной цены карточки. Расходы и суммы обеспечений оставлены пустыми до ввода.</p>
      : !hasSavedAssessment
        ? <p className="financial-assessment-note">Цена в карточке неизвестна, поэтому она не подставлена. Заполните сценарии вручную; неизвестные суммы не считаются нулём.</p>
        : null}

    <div className="financial-scenario-tabs" role="group" aria-label="Выберите финансовый сценарий">
      {FINANCIAL_SCENARIO_TYPES.map((scenarioType) => <button
        type="button"
        key={scenarioType}
        className={selectedType === scenarioType ? 'is-active' : ''}
        aria-pressed={selectedType === scenarioType}
        onClick={() => setSelectedType(scenarioType)}
        data-testid={`financial-scenario-tab-${scenarioType}`}
      >{labels[scenarioType]}</button>)}
    </div>
    {!hasSavedAssessment && <p className="financial-assessment-note">Три сценария начинаются с одинаковой известной цены и пустых расходов. Это не прогноз и не готовые оптимистичные или пессимистичные допущения — измените каждую вкладку вручную.</p>}

    <div className="financial-assessment-fields">
      {amountFields.map(([field, label]) => <label className="economics-field" key={field}>
        <span>{label}</span>
        <div className="economics-input-wrap">
          <input
            type="number"
            min="0"
            max={MAX_FINANCIAL_AMOUNT}
            step="0.01"
            inputMode="decimal"
            value={current[field] ?? ''}
            onChange={(event) => updateAmount(field, event.target.value)}
            aria-label={`${label}, сценарий ${labels[selectedType]}`}
            disabled={!loaded || save.isPending || query.isError}
            data-testid={`financial-${selectedType}-${field}`}
          />
          <span>₽</span>
        </div>
      </label>)}
    </div>

    <p className="financial-assessment-note">Если расход или обеспечение точно не предусмотрены, укажите 0 ₽. Возвратные обеспечения не входят в расходы и прибыль, но учитываются в резерве средств.</p>

    <div className="financial-assessment-results" aria-live="polite" data-testid="financial-assessment-results">
      <div><span>Общие расходы без возвратных обеспечений</span><strong>{rub(currentResult.expensesExcludingRefundableSecurity)}</strong></div>
      <div className={currentResult.unprofitable ? 'is-loss' : currentResult.potentialProfit !== null && currentResult.potentialProfit > 0 ? 'is-profit' : ''}>
        <span>Потенциальная прибыль</span><strong>{rub(currentResult.potentialProfit)}</strong>
      </div>
      <div><span>Рентабельность по выручке</span><strong>{percentage(currentResult.revenueMarginPercent)}</strong></div>
      <div><span>Временно резервируемые средства</span><strong>{rub(currentResult.temporaryReserve)}</strong></div>
    </div>
    {currentResult.unprofitable && <div className="economics-warning" role="alert" data-testid="financial-assessment-loss">Внимание: расчётная прибыль отрицательная для сценария «{labels[selectedType]}».</div>}

    <div className="financial-comparison-wrap">
      <table className="financial-comparison-table" data-testid="financial-comparison-table">
        <thead><tr><th>Сценарий</th><th>Расходы без обеспечений</th><th>Потенциальная прибыль</th><th>Рентабельность</th><th>Резерв</th></tr></thead>
        <tbody>{comparison.map(({ scenario, result }) => <tr
          key={scenario.scenarioType}
          className={result.unprofitable ? 'is-loss' : result.potentialProfit !== null && result.potentialProfit > 0 ? 'is-profit' : ''}
        >
          <th scope="row">{labels[scenario.scenarioType]}</th>
          <td>{rub(result.expensesExcludingRefundableSecurity)}</td>
          <td>{rub(result.potentialProfit)}</td>
          <td>{percentage(result.revenueMarginPercent)}</td>
          <td>{rub(result.temporaryReserve)}</td>
        </tr>)}</tbody>
      </table>
    </div>

    {validationError && <div className="economics-error" role="alert" data-testid="financial-assessment-validation-error">{validationError}</div>}
    {save.isError && <div className="economics-error" role="alert">Не удалось сохранить сценарии. Проверьте значения и повторите попытку.</div>}
    {savedMessage && <div className="economics-success" role="status">Три сценария сохранены для этой закупки.</div>}

    <div className="financial-assessment-actions">
      <span>Расчёт основан на введённых предположениях, не является гарантией прибыли. Обеспечения учитываются как возвратный резерв; возможное удержание в расходах не смоделировано.</span>
      <button
        type="button"
        className="button-primary"
        onClick={saveAssessment}
        disabled={!loaded || save.isPending || !!validationError || !isDirty || query.isError}
        data-testid="financial-assessment-save"
      >{save.isPending ? 'Сохраняем…' : 'Сохранить расчёт'}</button>
    </div>
  </section>;
}
