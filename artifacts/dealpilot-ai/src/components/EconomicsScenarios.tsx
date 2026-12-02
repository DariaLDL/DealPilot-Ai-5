import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetDealPilotEconomicsScenariosQueryKey,
  useGetDealPilotEconomicsScenarios,
  useSaveDealPilotEconomicsScenario,
  type EconomicsScenario,
  type EconomicsScenarioInput,
  type OpportunityEconomics,
} from '@workspace/api-client-react';
import {
  calculateEconomics,
  calculateMaxDiscount,
  calculateScenario,
  STANDARD_SCENARIO_DISCOUNTS,
  type EconomicsInput,
} from '@/lib/economics';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const compactMoney = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });
const money = (value: number | null) => value === null ? '—' : `${number.format(value)} ₽`;
const margin = (value: number | null) => value === null ? '—' : `${number.format(value)}%`;

function toEconomicsInput(saved: OpportunityEconomics, discount = saved.plannedDiscountPercent): EconomicsInput {
  return {
    initialPrice: saved.initialPrice,
    plannedDiscountPercent: discount,
    productCost: saved.productCost,
    logistics: saved.logistics,
    installation: saved.installation,
    bankGuarantee: saved.bankGuarantee,
    otherCosts: saved.otherCosts,
  };
}

function rowTone(profit: number | null) {
  if (profit === null || profit === 0) return 'scenario-row-neutral';
  return profit < 0 ? 'scenario-row-loss' : 'scenario-row-profit';
}

function limitLabel(result: ReturnType<typeof calculateMaxDiscount>) {
  if (result.maxDiscountPercent !== null) return `${number.format(result.maxDiscountPercent)}%`;
  switch (result.reason) {
    case 'zero-price': return 'Не рассчитывается: начальная цена равна 0 ₽';
    case 'unreachable': return 'Недостижимо: затраты выше допустимого предложения';
    case 'target-not-set': return 'Укажите желаемую рентабельность';
    default: return 'Сохраните цену и все расходы';
  }
}

function targetError(value: number | null, raw: string) {
  if (raw.trim() === '') return null;
  if (value === null || !Number.isFinite(value) || value < 0 || value > 99.99) {
    return 'Минимальная рентабельность должна быть от 0 до 99,99%.';
  }
  if (Math.abs(value * 100 - Math.round(value * 100)) > 0.00001) {
    return 'Укажите не более двух знаков после запятой.';
  }
  return null;
}

export default function EconomicsScenarios({
  opportunityId,
  savedEconomics,
  baseIsDirty,
}: {
  opportunityId: string;
  savedEconomics: OpportunityEconomics | undefined;
  baseIsDirty: boolean;
}) {
  const queryClient = useQueryClient();
  const scenariosQuery = useGetDealPilotEconomicsScenarios(opportunityId);
  const save = useSaveDealPilotEconomicsScenario();
  const [selectedDiscount, setSelectedDiscount] = useState(0);
  const [minimumMarginDraft, setMinimumMarginDraft] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState('');
  const latestSavedMargin = scenariosQuery.data?.scenarios.at(-1)?.minimumSalesMarginPercent;
  const minimumMarginText = minimumMarginDraft ?? (latestSavedMargin == null ? '' : String(latestSavedMargin));
  const minimumMargin = minimumMarginText.trim() === '' ? null : Number(minimumMarginText);
  const invalidTarget = targetError(minimumMargin, minimumMarginText);

  const baseInput = savedEconomics ? toEconomicsInput(savedEconomics, 0) : null;
  const costs = baseInput
    ? [baseInput.productCost, baseInput.logistics, baseInput.installation, baseInput.bankGuarantee, baseInput.otherCosts]
    : [];
  const baseComplete = !!baseInput
    && baseInput.initialPrice !== null
    && baseInput.initialPrice > 0
    && costs.every((value) => value !== null);
  const selectedResult = baseInput ? calculateScenario(baseInput, selectedDiscount) : null;

  const standardRows = STANDARD_SCENARIO_DISCOUNTS.map((discountPercent) => ({
    discountPercent,
    result: baseInput ? calculateScenario(baseInput, discountPercent) : null,
    selected: selectedDiscount === discountPercent,
    label: null as string | null,
  }));
  const displayRows = selectedDiscount === 0 || STANDARD_SCENARIO_DISCOUNTS.some((value) => value === selectedDiscount)
    ? standardRows
    : [...standardRows, {
      discountPercent: selectedDiscount,
      result: selectedResult,
      selected: true,
      label: 'Выбранный',
    }].sort((a, b) => a.discountPercent - b.discountPercent);

  const breakEvenLimit = baseInput ? calculateMaxDiscount(baseInput) : { maxDiscountPercent: null, reason: 'incomplete' as const };
  const targetLimit = baseInput && minimumMargin !== null
    ? calculateMaxDiscount(baseInput, minimumMargin)
    : { maxDiscountPercent: null, reason: baseInput ? 'target-not-set' as const : 'incomplete' as const };
  const curve = useMemo(() => Array.from({ length: 51 }, (_, discountPercent) => ({
    discountPercent,
    profit: baseInput ? calculateEconomics({ ...baseInput, plannedDiscountPercent: discountPercent }).profit : null,
  })), [baseInput?.initialPrice, baseInput?.productCost, baseInput?.logistics, baseInput?.installation, baseInput?.bankGuarantee, baseInput?.otherCosts]);

  const savedScenarios = scenariosQuery.data?.scenarios ?? [];
  const duplicateScenario = baseInput && savedScenarios.some((scenario) =>
    scenario.discountPercent === selectedDiscount
    && scenario.minimumSalesMarginPercent === minimumMargin
    && scenario.initialPrice === baseInput.initialPrice
    && scenario.productCost === baseInput.productCost
    && scenario.logistics === baseInput.logistics
    && scenario.installation === baseInput.installation
    && scenario.bankGuarantee === baseInput.bankGuarantee
    && scenario.otherCosts === baseInput.otherCosts,
  );
  const canSave = baseComplete && !baseIsDirty && !invalidTarget && !save.isPending && !duplicateScenario;

  const handleSaveScenario = () => {
    if (!canSave) return;
    const data: EconomicsScenarioInput = {
      discountPercent: selectedDiscount,
      minimumSalesMarginPercent: minimumMargin,
    };
    setSaveMessage('');
    save.mutate({ opportunityId, data }, {
      onSuccess: (scenario: EconomicsScenario) => {
        const key = getGetDealPilotEconomicsScenariosQueryKey(opportunityId);
        queryClient.setQueryData(key, (old: { scenarios: EconomicsScenario[] } | undefined) => ({
          scenarios: [...(old?.scenarios ?? []), scenario],
        }));
        void queryClient.invalidateQueries({ queryKey: key });
        setSaveMessage('Сценарий сохранён с копией текущих исходных затрат.');
      },
    });
  };

  return <section className="scenario-section" aria-labelledby="scenario-title" data-testid="economics-scenarios">
    <div className="scenario-section-heading">
      <div>
        <h4 id="scenario-title">Сценарии участия</h4>
        <p>Расчёты используют последние сохранённые параметры закупки.</p>
      </div>
      <span className="scenario-snapshot-note">0–50% · шаг 1%</span>
    </div>

    {!savedEconomics
      ? <p className="scenario-notice">Сначала заполните и сохраните базовую экономику закупки.</p>
      : baseIsDirty
        ? <p className="scenario-notice">Есть несохранённые изменения базового расчёта. Сохраните их, чтобы сценарии использовали обновлённые затраты.</p>
        : !baseComplete
          ? <p className="scenario-notice">Для расчёта укажите цену больше 0 ₽ и заполните все расходы. Если расхода нет — сохраните 0 ₽.</p>
          : null}

    <div className="scenario-limit-grid">
      <div><span>Максимальный безубыточный дисконт</span><strong data-testid="scenario-break-even-limit">{limitLabel(breakEvenLimit)}</strong></div>
      <label className="scenario-margin-target">
        <span>Желаемая мин. рентабельность продаж</span>
        <div className="economics-input-wrap">
          <input
            type="number" min="0" max="99.99" step="0.01" inputMode="decimal"
            value={minimumMarginText}
            onChange={(event) => {
              setMinimumMarginDraft(event.target.value);
              setSaveMessage('');
              save.reset();
            }}
            aria-label="Желаемая минимальная рентабельность продаж (%)"
            data-testid="scenario-minimum-margin"
          />
          <span>%</span>
        </div>
        {invalidTarget && <small className="scenario-validation" role="alert">{invalidTarget}</small>}
      </label>
      <div><span>Макс. дисконт с этой рентабельностью</span><strong data-testid="scenario-target-limit">{limitLabel(targetLimit)}</strong></div>
    </div>

    <label className="scenario-slider-label" htmlFor={`scenario-discount-${opportunityId}`}>
      <span>Дисконт выбранного сценария</span>
      <strong data-testid="scenario-selected-discount">{selectedDiscount}%</strong>
    </label>
    <input
      id={`scenario-discount-${opportunityId}`}
      className="scenario-slider"
      type="range" min="0" max="50" step="1" value={selectedDiscount}
      onChange={(event) => {
        setSelectedDiscount(Number(event.target.value));
        setSaveMessage('');
        save.reset();
      }}
      aria-label="Дисконт сценария от 0 до 50 процентов"
      disabled={!baseComplete || baseIsDirty}
      data-testid="scenario-discount-slider"
    />
    <div className="scenario-slider-ticks" aria-hidden="true"><span>0%</span><span>10%</span><span>20%</span><span>30%</span><span>40%</span><span>50%</span></div>

    <div className="scenario-selected-results" data-testid="scenario-selected-results" aria-live="polite">
      <div><span>Цена предложения</span><strong>{money(selectedResult?.offerPrice ?? null)}</strong></div>
      <div><span>Общие затраты</span><strong>{money(selectedResult?.totalCosts ?? null)}</strong></div>
      <div className={rowTone(selectedResult?.profit ?? null)}><span>Ожидаемая прибыль</span><strong>{money(selectedResult?.profit ?? null)}</strong></div>
      <div><span>Рентабельность продаж</span><strong>{margin(selectedResult?.salesMarginPercent ?? null)}</strong></div>
    </div>

    <div className="scenario-table-wrap">
      <table className="scenario-table" data-testid="scenario-table">
        <thead><tr><th>Сценарий / дисконт</th><th>Цена предложения, ₽</th><th>Общие затраты, ₽</th><th>Ожидаемая прибыль, ₽</th><th>Рентабельность продаж, %</th></tr></thead>
        <tbody>{displayRows.map(({ discountPercent, result, selected, label }) => <tr
          className={`${rowTone(result?.profit ?? null)}${selected ? ' scenario-row-selected' : ''}`}
          key={discountPercent}
          data-testid={`scenario-row-${discountPercent}`}
        >
          <th scope="row">{label ? `${label} · ` : ''}{discountPercent}%</th>
          <td>{money(result?.offerPrice ?? null)}</td>
          <td>{money(result?.totalCosts ?? null)}</td>
          <td>{money(result?.profit ?? null)}</td>
          <td>{margin(result?.salesMarginPercent ?? null)}</td>
        </tr>)}</tbody>
      </table>
    </div>

    <div className="scenario-chart-block">
      <div className="scenario-chart-heading">
        <div><strong>Прибыль в зависимости от дисконта</strong><span>На основе последней сохранённой себестоимости и расходов</span></div>
      </div>
      <div className="scenario-chart" role="img" aria-label="График ожидаемой прибыли при дисконте от 0 до 50 процентов" data-testid="scenario-profit-chart">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={curve} margin={{ top: 10, right: 10, bottom: 4, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis
              dataKey="discountPercent" type="number" domain={[0, 50]} ticks={[0, 10, 20, 30, 40, 50]}
              tickFormatter={(value: number) => `${value}%`} tick={{ fontSize: 10 }} stroke="#89938a"
            />
            <YAxis
              type="number" tickFormatter={(value: number) => compactMoney.format(value)}
              tick={{ fontSize: 9 }} stroke="#89938a" width={68}
            />
            <Tooltip
              labelFormatter={(value: number) => `Дисконт: ${value}%`}
              formatter={(value) => [
                typeof value === 'number' ? money(value) : value == null ? 'Нет данных' : String(value),
                'Ожидаемая прибыль',
              ]}
              contentStyle={{ borderRadius: 6, borderColor: '#ddd8cd', fontSize: 11 }}
            />
            <ReferenceLine y={0} stroke="#92968f" strokeDasharray="4 4" />
            <Line
              type="linear" dataKey="profit" name="Ожидаемая прибыль" stroke="#36735c"
              strokeWidth={2} dot={false} activeDot={{ r: 4 }}
              connectNulls={false} isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>

    <div className="scenario-saved-block">
      <div className="scenario-saved-heading">
        <div><strong>Сохранённые сценарии</strong><span>Сравнение сохраняет копию исходных финансовых параметров.</span></div>
        <button type="button" className="button-primary" onClick={handleSaveScenario} disabled={!canSave} data-testid="scenario-save">
          {save.isPending ? 'Сохраняем…' : duplicateScenario ? 'Уже сохранён' : 'Сохранить сценарий'}
        </button>
      </div>
      {saveMessage && <p className="scenario-success" role="status">{saveMessage}</p>}
      {save.isError && <p className="scenario-validation" role="alert">Не удалось сохранить сценарий. Проверьте, что базовый расчёт сохранён полностью, и повторите попытку.</p>}
      {scenariosQuery.isLoading && <p className="scenario-notice" role="status">Загружаем сохранённые сценарии…</p>}
      {scenariosQuery.isError && <p className="scenario-validation" role="alert">Не удалось загрузить сценарии. <button type="button" onClick={() => void scenariosQuery.refetch()}>Повторить</button></p>}
      {!scenariosQuery.isLoading && savedScenarios.length === 0 && <p className="scenario-empty">Сохранённых вариантов пока нет.</p>}
      {savedScenarios.length > 0 && <div className="scenario-table-wrap">
        <table className="scenario-table scenario-saved-table" data-testid="saved-scenarios-table">
          <thead><tr><th>Дисконт</th><th>Цена предложения, ₽</th><th>Общие затраты, ₽</th><th>Ожидаемая прибыль, ₽</th><th>Рентабельность продаж, %</th><th>Мин. рентабельность, %</th></tr></thead>
          <tbody>{savedScenarios.map((scenario) => {
            const snapshot: EconomicsInput = {
              initialPrice: scenario.initialPrice,
              plannedDiscountPercent: scenario.discountPercent,
              productCost: scenario.productCost,
              logistics: scenario.logistics,
              installation: scenario.installation,
              bankGuarantee: scenario.bankGuarantee,
              otherCosts: scenario.otherCosts,
            };
            const result = calculateEconomics(snapshot);
            return <tr className={rowTone(result.profit)} key={scenario.id} data-testid={`saved-scenario-${scenario.id}`}>
              <th scope="row">{scenario.discountPercent}%</th>
              <td>{money(result.offerPrice)}</td>
              <td>{money(result.totalCosts)}</td>
              <td>{money(result.profit)}</td>
              <td>{margin(result.salesMarginPercent)}</td>
              <td>{margin(scenario.minimumSalesMarginPercent)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </div>

    <p className="scenario-disclaimer">Это расчётная оценка по сохранённым предположениям, а не гарантия победы или фактической прибыли. Сохранённые сценарии сохраняют исходные затраты на момент создания.</p>
  </section>;
}
