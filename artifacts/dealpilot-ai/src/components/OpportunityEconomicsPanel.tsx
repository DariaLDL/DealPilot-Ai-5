import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetDealPilotOpportunityEconomicsQueryKey,
  useGetDealPilotOpportunityEconomics,
  useSaveDealPilotOpportunityEconomics,
  type OpportunityEconomics,
  type OpportunityEconomicsInput,
} from '@workspace/api-client-react';
import {
  calculateEconomics,
  MAX_ECONOMICS_AMOUNT,
  validateEconomicsInput,
} from '@/lib/economics';
import EconomicsScenarios from './EconomicsScenarios';

const amountFields = [
  ['initialPrice', 'Начальная цена закупки'],
  ['productCost', 'Себестоимость продукции'],
  ['logistics', 'Логистика'],
  ['installation', 'Монтаж'],
  ['bankGuarantee', 'Банковская гарантия'],
  ['otherCosts', 'Прочие расходы'],
] as const;
type AmountField = typeof amountFields[number][0];
const money = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const rub = (value: number | null) => value === null ? '—' : `${money.format(value)} ₽`;

function blankEconomics(initialPrice: number | null): OpportunityEconomicsInput {
  return {
    initialPrice,
    plannedDiscountPercent: 0,
    productCost: null,
    logistics: null,
    installation: null,
    bankGuarantee: null,
    otherCosts: null,
  };
}

function requestError(error: unknown): string {
  return error instanceof Error ? error.message : 'Не удалось сохранить расчёт. Попробуйте ещё раз.';
}

export default function OpportunityEconomicsPanel({ opportunityId, initialPrice }: { opportunityId: string; initialPrice: number | null }) {
  const queryClient = useQueryClient();
  const query = useGetDealPilotOpportunityEconomics({
    query: { queryKey: getGetDealPilotOpportunityEconomicsQueryKey(), staleTime: 30_000, refetchOnWindowFocus: false },
  });
  const save = useSaveDealPilotOpportunityEconomics();
  const [form, setForm] = useState<OpportunityEconomicsInput>(() => blankEconomics(initialPrice));
  const [loaded, setLoaded] = useState(false);
  const [savedMessage, setSavedMessage] = useState(false);

  useEffect(() => {
    if (!query.data) return;
    const saved = query.data.economics.find((item) => item.opportunityId === opportunityId);
    setForm(saved ? {
      initialPrice: saved.initialPrice,
      plannedDiscountPercent: saved.plannedDiscountPercent,
      productCost: saved.productCost,
      logistics: saved.logistics,
      installation: saved.installation,
      bankGuarantee: saved.bankGuarantee,
      otherCosts: saved.otherCosts,
    } : blankEconomics(initialPrice));
    setLoaded(true);
  }, [query.data, opportunityId, initialPrice]);

  const result = useMemo(() => calculateEconomics(form), [form]);
  const validationError = validateEconomicsInput(form);
  const savedEconomics = query.data?.economics.find((item) => item.opportunityId === opportunityId);
  const baseFields: Array<keyof OpportunityEconomicsInput> = [
    'initialPrice', 'plannedDiscountPercent', 'productCost', 'logistics',
    'installation', 'bankGuarantee', 'otherCosts',
  ];
  const baseIsDirty = !savedEconomics || baseFields.some((field) => savedEconomics[field] !== form[field]);
  const updateAmount = (field: AmountField, raw: string) => {
    setSavedMessage(false);
    save.reset();
    setForm((current) => ({ ...current, [field]: raw === '' ? null : Number(raw) }));
  };

  const onSave = () => {
    if (!loaded || validationError) return;
    setSavedMessage(false);
    save.mutate({ opportunityId, data: form }, {
      onSuccess: (saved) => {
        queryClient.setQueryData(getGetDealPilotOpportunityEconomicsQueryKey(), (old: { economics: typeof saved[] } | undefined) => old
          ? { economics: [...old.economics.filter((item) => item.opportunityId !== saved.opportunityId), saved] }
          : { economics: [saved] });
        void queryClient.invalidateQueries({ queryKey: getGetDealPilotOpportunityEconomicsQueryKey() });
        setSavedMessage(true);
      },
    });
  };

  return <section className="detail-section economics-panel" aria-labelledby="economics-title" data-testid="opportunity-economics">
    <div className="economics-heading">
      <div><h3 id="economics-title">Экономика закупки</h3><p>Плановый расчёт для этой закупки</p></div>
      {loaded && <span className="economics-saved-mark">Данные этой закупки</span>}
    </div>

    {query.isLoading && <p className="economics-inline-message" role="status">Загружаем сохранённый расчёт…</p>}
    {query.isError && <div className="economics-error" role="alert">Не удалось загрузить сохранённые значения. <button type="button" onClick={() => void query.refetch()}>Повторить</button></div>}

    <div className="economics-fields">
      {amountFields.slice(0, 1).map(([field, label]) => <label className="economics-field" key={field}>
        <span>{label}</span>
        <div className="economics-input-wrap">
          <input
            type="number" min="0" max={MAX_ECONOMICS_AMOUNT} step="0.01" inputMode="decimal"
            value={form[field] ?? ''}
            onChange={(event) => updateAmount(field, event.target.value)}
            aria-label={label} disabled={!loaded || save.isPending}
            data-testid={`economics-${field}`}
          />
          <span>₽</span>
        </div>
        {field === 'initialPrice' && initialPrice !== null && !query.data?.economics.some((item) => item.opportunityId === opportunityId)
          ? <small>Начальная цена подставлена из карточки; уточните её перед расчётом.</small>
          : null}
      </label>)}
      <label className="economics-field">
        <span>Планируемый дисконт</span>
        <div className="economics-input-wrap">
          <input
            type="number" min="0" max="100" step="0.01" inputMode="decimal"
            value={form.plannedDiscountPercent}
            onChange={(event) => {
              setSavedMessage(false);
              save.reset();
              setForm((current) => ({ ...current, plannedDiscountPercent: Number(event.target.value) }));
            }}
            aria-label="Планируемый дисконт (%)" disabled={!loaded || save.isPending}
            data-testid="economics-discount"
          />
          <span>%</span>
        </div>
      </label>
      {amountFields.slice(1).map(([field, label]) => <label className="economics-field" key={field}>
        <span>{label}</span>
        <div className="economics-input-wrap">
          <input
            type="number" min="0" max={MAX_ECONOMICS_AMOUNT} step="0.01" inputMode="decimal"
            value={form[field] ?? ''}
            onChange={(event) => updateAmount(field, event.target.value)}
            aria-label={label} disabled={!loaded || save.isPending}
            data-testid={`economics-${field}`}
          />
          <span>₽</span>
        </div>
      </label>)}
    </div>

    <p className="economics-help">Все суммы в рублях. Заполните себестоимость и расходы. Если какого-либо расхода нет, укажите 0 ₽; незаполненные расходы не считаются нулевыми.</p>

    <div className="economics-results" aria-live="polite" data-testid="economics-results">
      <div><span>Цена предложения с дисконтом</span><strong>{rub(result.offerPrice)}</strong></div>
      <div><span>Общая сумма затрат</span><strong>{rub(result.totalCosts)}</strong></div>
      <div className={result.unprofitable ? 'economics-result-loss' : result.profit !== null && result.profit > 0 ? 'economics-result-profit' : ''}>
        <span>Ожидаемая прибыль</span>
        <strong>{rub(result.profit)}</strong>
      </div>
      <div><span>Рентабельность продаж</span><strong>{result.salesMarginPercent === null ? '—' : `${money.format(result.salesMarginPercent)}%`}</strong></div>
      <div><span>Минимальная безубыточная цена предложения</span><strong>{rub(result.breakEvenOfferPrice)}</strong></div>
    </div>

    {result.unprofitable && <div className="economics-warning" role="alert" data-testid="economics-loss">Убыточная закупка</div>}
    {!result.unprofitable && result.profit !== null && result.profit > 0 && <div className="economics-success" role="status">Плановая прибыль положительная; рентабельность продаж — {money.format(result.salesMarginPercent ?? 0)}%.</div>}
    {validationError && <div className="economics-error" role="alert" data-testid="economics-validation-error">{validationError}</div>}
    {save.isError && <div className="economics-error" role="alert">{requestError(save.error)}</div>}
    {savedMessage && <div className="economics-success" role="status">Расчёт сохранён для этой закупки.</div>}

    <div className="economics-actions">
      <span>Цена безубыточности равна сумме затрат. Расчёт не гарантирует победу или фактическую прибыль.</span>
      <button type="button" className="button-primary" onClick={onSave} disabled={!loaded || save.isPending || !!validationError || query.isError} data-testid="economics-save">
        {save.isPending ? 'Сохраняем…' : 'Сохранить расчёт'}
      </button>
    </div>
    <EconomicsScenarios opportunityId={opportunityId} savedEconomics={savedEconomics as OpportunityEconomics | undefined} baseIsDirty={baseIsDirty} />
  </section>;
}
