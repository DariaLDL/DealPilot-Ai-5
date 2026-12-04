import { useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Area, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from "recharts";
import {
  getGetDealPilotFinancesQueryKey,
  useCreateDealPilotFinanceEntry,
  useCreateDealPilotFinanceProject,
  useDeleteDealPilotFinanceEntry,
  useDeleteDealPilotFinanceProject,
  useGetDealPilotApplications,
  useGetDealPilotClients,
  useGetDealPilotFinances,
  useSaveDealPilotFinanceGoal,
  useUpdateDealPilotFinanceEntry,
  useUpdateDealPilotFinanceProject,
  type DealPilotFinanceEntry,
  type DealPilotFinanceEntryInput,
  type DealPilotFinanceEntryKind,
  type DealPilotFinanceGoalPeriod,
  type DealPilotFinanceProject,
  type DealPilotFinanceProjectInput,
} from "@workspace/api-client-react";
import { ArrowDownLeft, ArrowUpRight, Banknote, BriefcaseBusiness, CalendarDays, Check, ChevronDown, CircleAlert, Download, FileSpreadsheet, Pencil, Plus, Receipt, Target, Trash2, TrendingUp, X } from "lucide-react";
import {
  buildFinanceReportCsv,
  buildIncomeChart,
  goalProgress,
  periodLabel,
  summarizeFinance,
  type FinanceEntryRecord,
  type FinanceProjectRecord,
} from "../lib/my-finances";
import "./my-finances.css";

const rub = (amount: number | null | undefined) => amount == null
  ? "Не указано"
  : `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(amount)} ₽`;
const errorText = (error: unknown) => error instanceof Error
  ? error.message
  : "Не удалось выполнить действие. Проверьте соединение и повторите попытку.";
const entryLabels: Record<DealPilotFinanceEntryKind, string> = {
  planned_income: "Плановое поступление",
  income: "Фактическое поступление",
  expense: "Расход",
  commission: "Комиссия",
};
const periodNames: Record<DealPilotFinanceGoalPeriod, string> = { week: "Неделя", month: "Месяц", year: "Год" };
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const dateLabel = (date: string | null) => {
  if (!date) return "Дата не указана";
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric" }).format(new Date(year, month - 1, day));
};
const toProjectRecord = (project: DealPilotFinanceProject): FinanceProjectRecord => project;
const toEntryRecord = (entry: DealPilotFinanceEntry): FinanceEntryRecord => entry;
const blankProject = (): DealPilotFinanceProjectInput => ({ name: "", clientId: null, applicationId: null, contractAmount: null, notes: "" });
const blankEntry = (): DealPilotFinanceEntryInput => ({ kind: "income", amount: 0, entryDate: today(), description: "" });

function ProjectDialog({ initial, editing, clients, applications, busy, error, onClose, onSave }: {
  initial: DealPilotFinanceProjectInput;
  editing: boolean;
  clients: { id: string; name: string }[];
  applications: { id: string; title: string; organization: string; orderAmount: number | null; paidAmount: number | null }[];
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (data: DealPilotFinanceProjectInput) => void;
}) {
  const [form, setForm] = useState(initial);
  const set = <K extends keyof DealPilotFinanceProjectInput>(key: K, value: DealPilotFinanceProjectInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const selectedApplication = applications.find((application) => application.id === form.applicationId);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    onSave({ ...form, name: form.name.trim(), notes: form.notes.trim() });
  };
  return <div className="fin-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="fin-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-project-title">
      <header className="fin-dialog-head"><div><span className="fin-kicker">{editing ? "КАРТОЧКА ПРОЕКТА" : "НОВЫЙ ПРОЕКТ"}</span><h2 id="finance-project-title">{editing ? "Изменить проект" : "Добавить проект"}</h2></div><button type="button" className="fin-icon-button" onClick={onClose} disabled={busy} aria-label="Закрыть" data-testid="button-close-project"><X size={18} /></button></header>
      <form className="fin-form" onSubmit={submit}>
        <label className="fin-field wide"><span>Название проекта <i>*</i></span><input autoFocus required maxLength={300} value={form.name} onChange={(event) => set("name", event.target.value)} placeholder="Например, редизайн сайта" data-testid="input-finance-project-name" /></label>
        {!editing && <>
          <label className="fin-field"><span>Клиент из CRM</span><span className="fin-select"><select value={form.clientId ?? ""} onChange={(event) => set("clientId", event.target.value || null)} data-testid="select-finance-client"><option value="">Не связывать</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select><ChevronDown size={14} /></span></label>
          <label className="fin-field"><span>Заявка на фриланс-заказ</span><span className="fin-select"><select value={form.applicationId ?? ""} onChange={(event) => set("applicationId", event.target.value || null)} data-testid="select-finance-application"><option value="">Не связывать</option>{applications.map((application) => <option key={application.id} value={application.id}>{application.title}{application.organization ? ` — ${application.organization}` : ""}{application.orderAmount === null ? "" : ` · ${rub(application.orderAmount)}`}</option>)}</select><ChevronDown size={14} /></span><small>Доступны только записи категории «Фриланс-заказ».{selectedApplication?.paidAmount ? ` Подтверждённая оплата ${rub(selectedApplication.paidAmount)} перенесётся как операция без даты.` : ""}</small></label>
        </>}
        <label className="fin-field wide"><span>Стоимость по договору, ₽</span><input type="number" min="0" max="999999999999.99" step="0.01" inputMode="decimal" value={form.contractAmount ?? ""} onChange={(event) => set("contractAmount", event.target.value === "" ? null : Number(event.target.value))} placeholder="Оставьте пустым, если сумма неизвестна" data-testid="input-finance-contract" /><small>При привязке заявки её известная сумма подставится автоматически, если здесь не указать свою.</small></label>
        <label className="fin-field wide"><span>Заметки</span><textarea rows={3} maxLength={4000} value={form.notes} onChange={(event) => set("notes", event.target.value)} placeholder="Условия, этапы и важный контекст" data-testid="input-finance-project-notes" /></label>
        {error && <p className="fin-form-error" role="alert" data-testid="finance-project-error"><CircleAlert size={15} />{error}</p>}
        <footer className="fin-dialog-actions"><button type="button" className="fin-button quiet" onClick={onClose} disabled={busy} data-testid="button-cancel-project">Отмена</button><button type="submit" className="fin-button primary" disabled={busy || !form.name.trim()} data-testid="button-save-project">{busy ? "Сохраняем…" : <><Check size={15} />Сохранить проект</>}</button></footer>
      </form>
    </section>
  </div>;
}

function EntryDialog({ initial, editing, projectName, busy, error, onClose, onSave }: {
  initial: DealPilotFinanceEntryInput;
  editing: boolean;
  projectName: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (data: DealPilotFinanceEntryInput) => void;
}) {
  const [form, setForm] = useState(initial);
  const set = <K extends keyof DealPilotFinanceEntryInput>(key: K, value: DealPilotFinanceEntryInput[K]) => setForm((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.amount < 0 || !Number.isFinite(form.amount)) return;
    onSave({ ...form, description: form.description.trim(), entryDate: form.entryDate || null });
  };
  return <div className="fin-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="fin-dialog fin-entry-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-entry-title">
      <header className="fin-dialog-head"><div><span className="fin-kicker">ОПЕРАЦИЯ · {projectName}</span><h2 id="finance-entry-title">{editing ? "Изменить операцию" : "Новая операция"}</h2></div><button type="button" className="fin-icon-button" onClick={onClose} disabled={busy} aria-label="Закрыть" data-testid="button-close-entry"><X size={18} /></button></header>
      <form className="fin-form" onSubmit={submit}>
        <label className="fin-field wide"><span>Тип операции</span><span className="fin-select"><select value={form.kind} onChange={(event) => set("kind", event.target.value as DealPilotFinanceEntryKind)} data-testid="select-finance-entry-kind">{Object.entries(entryLabels).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}</select><ChevronDown size={14} /></span></label>
        <label className="fin-field"><span>Сумма, ₽ <i>*</i></span><input autoFocus type="number" required min="0" max="999999999999.99" step="0.01" inputMode="decimal" value={form.amount || ""} onChange={(event) => set("amount", event.target.value === "" ? 0 : Number(event.target.value))} data-testid="input-finance-entry-amount" /></label>
         <label className="fin-field"><span>Дата</span><input type="date" required={form.kind === "planned_income"} value={form.entryDate ?? ""} onChange={(event) => set("entryDate", event.target.value || null)} data-testid="input-finance-entry-date" /></label>
        <label className="fin-field wide"><span>Описание</span><input maxLength={1000} value={form.description} onChange={(event) => set("description", event.target.value)} placeholder="Например, аванс за первый этап" data-testid="input-finance-entry-description" /></label>
        {error && <p className="fin-form-error" role="alert" data-testid="finance-entry-error"><CircleAlert size={15} />{error}</p>}
        <footer className="fin-dialog-actions"><button type="button" className="fin-button quiet" onClick={onClose} disabled={busy} data-testid="button-cancel-entry">Отмена</button><button type="submit" className="fin-button primary" disabled={busy} data-testid="button-save-entry">{busy ? "Сохраняем…" : <><Check size={15} />Сохранить операцию</>}</button></footer>
      </form>
    </section>
  </div>;
}

function TrendChart({ points }: { points: ReturnType<typeof buildIncomeChart> }) {
  const hasData = points.some((point) => point.actual || point.planned);
  return <div className="fin-chart-wrap">
    {hasData ? <div className="fin-chart-recharts" role="img" aria-label="График фактических и плановых поступлений" data-testid="finance-income-chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs><linearGradient id="finance-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#83b8ff" stopOpacity=".22" /><stop offset="100%" stopColor="#83b8ff" stopOpacity=".015" /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="#789acc1c" strokeDasharray="3 5" />
          <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} tick={{ fill: "#a8bbd8", fontSize: 11 }} />
          <YAxis axisLine={false} tickLine={false} width={42} allowDecimals tick={{ fill: "#a8bbd8", fontSize: 11 }} tickFormatter={(value: number) => new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(value)} domain={[0, (maximum: number) => Math.max(1, maximum)]} />
          <Tooltip content={<FinanceChartTooltip />} cursor={{ stroke: "#b8c5bc", strokeDasharray: "3 4" }} />
          <Area type="monotone" dataKey="actual" name="Фактически получено" stroke="#83b8ff" strokeWidth={2.5} fill="url(#finance-area)" activeDot={{ r: 5, stroke: "#d8eaff", strokeWidth: 2 }} isAnimationActive={false} />
          <Line type="monotone" dataKey="planned" name="План" stroke="#7591bb" strokeWidth={2} strokeDasharray="5 5" dot={false} activeDot={{ r: 5, stroke: "#d8eaff", strokeWidth: 2 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div> : <div className="fin-chart-empty"><TrendingUp size={19} /><span>Поступлений с датой в этом периоде пока нет.</span></div>}
    <div className="fin-chart-legend"><span><i className="legend-actual" />Фактически получено</span><span><i className="legend-planned" />План</span></div>
  </div>;
}

function FinanceChartTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  return <div className="fin-tooltip"><strong>{label}</strong>{payload.map((item) => (
    <div key={String(item.dataKey)}><i style={{ background: item.color }} /><span>{item.name}</span><b>{rub(typeof item.value === "number" ? item.value : Number(item.value ?? 0))}</b></div>
  ))}</div>;
}

export default function MyFinancesPage() {
  const queryClient = useQueryClient();
  const financeQuery = useGetDealPilotFinances();
  const clientsQuery = useGetDealPilotClients();
  const applicationsQuery = useGetDealPilotApplications();
  const createProject = useCreateDealPilotFinanceProject();
  const updateProject = useUpdateDealPilotFinanceProject();
  const deleteProject = useDeleteDealPilotFinanceProject();
  const createEntry = useCreateDealPilotFinanceEntry();
  const updateEntry = useUpdateDealPilotFinanceEntry();
  const deleteEntry = useDeleteDealPilotFinanceEntry();
  const saveGoal = useSaveDealPilotFinanceGoal();
  const projects = financeQuery.data?.projects ?? [];
  const entries = financeQuery.data?.entries ?? [];
  const clients = clientsQuery.data?.clients ?? [];
  const applications = (applicationsQuery.data?.applications ?? []).filter((application) => application.category === "Фриланс-заказ");
  const [projectEditor, setProjectEditor] = useState<{ project: DealPilotFinanceProject | null; initial: DealPilotFinanceProjectInput } | null>(null);
  const [entryEditor, setEntryEditor] = useState<{ projectId: string; entry: DealPilotFinanceEntry | null; initial: DealPilotFinanceEntryInput } | null>(null);
  const [formError, setFormError] = useState("");
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [trendPeriod, setTrendPeriod] = useState<DealPilotFinanceGoalPeriod>("month");
  const [goalAmount, setGoalAmount] = useState("");
  const [goalPeriod, setGoalPeriod] = useState<DealPilotFinanceGoalPeriod>("month");
  const [goalPeriodTouched, setGoalPeriodTouched] = useState(false);
  const finance = useMemo(() => summarizeFinance(projects.map(toProjectRecord), entries.map(toEntryRecord)), [projects, entries]);
  const goal = financeQuery.data?.goal ?? null;
  const progress = useMemo(() => goalProgress(entries.map(toEntryRecord), goal), [entries, goal]);
  const chartPoints = useMemo(() => buildIncomeChart(entries.map(toEntryRecord), trendPeriod), [entries, trendPeriod]);
  const loading = financeQuery.isLoading || clientsQuery.isLoading || applicationsQuery.isLoading;
  const pending = createProject.isPending || updateProject.isPending || deleteProject.isPending || createEntry.isPending || updateEntry.isPending || deleteEntry.isPending || saveGoal.isPending;
  const invalidate = () => queryClient.invalidateQueries({ queryKey: getGetDealPilotFinancesQueryKey() });
  const clearError = () => setFormError("");
  const beginEditProject = (project: DealPilotFinanceProject) => setProjectEditor({ project, initial: { name: project.name, clientId: project.clientId, applicationId: project.applicationId, contractAmount: project.contractAmount, notes: project.notes } });
  const saveProject = (data: DealPilotFinanceProjectInput) => {
    clearError();
    if (projectEditor?.project) {
      updateProject.mutate({ projectId: projectEditor.project.id, data: { name: data.name, contractAmount: data.contractAmount, notes: data.notes } }, { onSuccess: () => { void invalidate(); setProjectEditor(null); }, onError: (error) => setFormError(errorText(error)) });
    } else {
      createProject.mutate({ data }, { onSuccess: () => { void invalidate(); setProjectEditor(null); }, onError: (error) => setFormError(errorText(error)) });
    }
  };
  const removeProject = (project: DealPilotFinanceProject) => {
    if (!window.confirm(`Удалить проект «${project.name}» и все его операции?`)) return;
    clearError();
    deleteProject.mutate({ projectId: project.id }, { onSuccess: () => { void invalidate(); if (activeProject === project.id) setActiveProject(null); }, onError: (error) => setFormError(errorText(error)) });
  };
  const saveEntry = (data: DealPilotFinanceEntryInput) => {
    if (!entryEditor) return;
    clearError();
    if (entryEditor.entry) {
      updateEntry.mutate({ projectId: entryEditor.projectId, entryId: entryEditor.entry.id, data }, { onSuccess: () => { void invalidate(); setEntryEditor(null); }, onError: (error) => setFormError(errorText(error)) });
    } else {
      createEntry.mutate({ projectId: entryEditor.projectId, data }, { onSuccess: () => { void invalidate(); setEntryEditor(null); }, onError: (error) => setFormError(errorText(error)) });
    }
  };
  const removeEntry = (entry: DealPilotFinanceEntry) => {
    if (!window.confirm("Удалить эту операцию?")) return;
    clearError();
    deleteEntry.mutate({ projectId: entry.projectId, entryId: entry.id }, { onSuccess: () => { void invalidate(); }, onError: (error) => setFormError(errorText(error)) });
  };
  const saveGoalValue = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(goalAmount || (goal ? String(goal.targetAmount) : ""));
    if (!Number.isFinite(amount) || amount < 0) return;
    clearError();
    saveGoal.mutate({ data: { targetAmount: amount, period: goalPeriodTouched ? goalPeriod : goal?.period ?? goalPeriod } }, { onSuccess: () => { void invalidate(); }, onError: (error) => setFormError(errorText(error)) });
  };
  const downloadCsv = () => {
    const csv = buildFinanceReportCsv(projects.map(toProjectRecord), entries.map(toEntryRecord));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `dealpilot-finances-${today()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <main className="my-finances-page page-enter" data-testid="finance-loading"><div className="fin-skeleton-heading"><span /><span /></div><div className="fin-skeleton-metrics"><i /><i /><i /><i /></div><div className="fin-skeleton-panel" /><div className="fin-skeleton-panel short" /></main>;
  if (financeQuery.isError || clientsQuery.isError || applicationsQuery.isError) {
    const failed = financeQuery.isError ? financeQuery : clientsQuery.isError ? clientsQuery : applicationsQuery;
    return <main className="my-finances-page page-enter"><section className="fin-state fin-error" role="alert"><span className="fin-state-icon"><CircleAlert size={20} /></span><h1>Финансы не загрузились</h1><p>{errorText(failed.error)}</p><button type="button" className="fin-button primary" onClick={() => { void financeQuery.refetch(); void clientsQuery.refetch(); void applicationsQuery.refetch(); }} data-testid="button-retry-finances">Повторить загрузку</button></section></main>;
  }

  return <main className="my-finances-page page-enter">
    <header className="fin-heading">
      <div><span className="fin-kicker"><i /> ФРИЛАНС · УЧЁТ ДЕНЕГ</span><h1>Мои финансы<span>.</span></h1><p>Проекты, поступления и расходы — в одной понятной картине.</p></div>
      <div className="fin-heading-actions"><button type="button" className="fin-button quiet" onClick={downloadCsv} disabled={!projects.length} data-testid="button-download-finance-csv"><Download size={16} />Скачать CSV</button><button type="button" className="fin-button primary" onClick={() => { clearError(); setProjectEditor({ project: null, initial: blankProject() }); }} data-testid="button-add-finance-project"><Plus size={16} />Новый проект</button></div>
    </header>
    <div className="fin-notice"><span><FileSpreadsheet size={15} /></span><p>Сводные показатели основаны на внесённых и записанных операциях. Это учётный результат, а не гарантия прибыли.</p></div>
    <section className="fin-summary" aria-label="Сводка">
      <div className="fin-summary-primary"><div className="fin-summary-label"><span className="fin-summary-icon"><Banknote size={16} /></span><span>Получено фактически</span></div><strong data-testid="finance-total-received">{rub(finance.totals.receivedIncome)}</strong><small>за всё время · по операциям</small></div>
      <div className="fin-summary-secondary"><span>К оплате</span><strong data-testid="finance-total-outstanding">{rub(finance.totals.outstanding)}</strong><small>{finance.totals.projectsWithUnknownContractAmount ? `Ещё ${finance.totals.projectsWithUnknownContractAmount} проектов без суммы договора` : "по известной стоимости договоров"}</small></div>
      <div className="fin-summary-secondary"><span>Расходы и комиссии</span><strong>{rub(finance.totals.expenses + finance.totals.commissions)}</strong><small>{rub(finance.totals.expenses)} расходы · {rub(finance.totals.commissions)} комиссии</small></div>
      <div className="fin-summary-secondary result"><span>Результат по операциям</span><strong data-testid="finance-total-result">{finance.totals.actualResult === null ? "Пока нет данных" : rub(finance.totals.actualResult)}</strong><small>по проектам с фактическими операциями</small></div>
    </section>
    <div className="fin-main-grid">
      <section className="fin-panel fin-goal-panel">
        <header className="fin-panel-head"><div className="fin-panel-title"><span className="fin-panel-icon goal"><Target size={16} /></span><div><h2>Цель по поступлениям</h2><p>Учитываются фактические платежи с указанной датой</p></div></div></header>
        {goal && progress ? <div className="fin-goal-current">
          <div className="fin-goal-numbers"><div><span>Получено за {periodLabel(goal.period)}</span><strong>{rub(progress.received)}</strong></div><div className="goal-target"><span>Цель</span><strong>{rub(goal.targetAmount)}</strong></div></div>
          <div className="fin-progress" role="progressbar" aria-valuenow={Math.round(progress.percentage)} aria-valuemin={0} aria-valuemax={100} aria-label="Прогресс цели"><span style={{ width: `${progress.percentage}%` }} /></div>
          <div className="fin-progress-caption"><strong>{new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(progress.percentage)}%</strong><span>{rub(progress.remaining)} до цели</span></div>
          {progress.undatedIncome > 0 && <p className="fin-undated-note">Не включено в прогресс: {rub(progress.undatedIncome)} поступлений без даты.</p>}
        </div> : <div className="fin-goal-empty"><strong>Задайте ориентир</strong><span>Сверяйте фактически датированные поступления с целью.</span></div>}
        <form className="fin-goal-form" onSubmit={saveGoalValue}><label><span>Сумма, ₽</span><input type="number" min="0" step="0.01" inputMode="decimal" value={goalAmount || (goal ? String(goal.targetAmount) : "")} onChange={(event) => setGoalAmount(event.target.value)} placeholder="Например, 120000" data-testid="input-finance-goal" /></label><label><span>Период</span><span className="fin-select"><select value={goalPeriodTouched ? goalPeriod : goal?.period ?? goalPeriod} onChange={(event) => { setGoalPeriod(event.target.value as DealPilotFinanceGoalPeriod); setGoalPeriodTouched(true); }} data-testid="select-finance-goal-period">{Object.entries(periodNames).map(([period, label]) => <option key={period} value={period}>{label}</option>)}</select><ChevronDown size={13} /></span></label><button type="submit" className="fin-button primary small" disabled={saveGoal.isPending || !goalAmount && !goal} data-testid="button-save-finance-goal">{saveGoal.isPending ? "…" : "Сохранить"}</button></form>
      </section>
      <section className="fin-panel fin-trend-panel">
        <header className="fin-panel-head"><div className="fin-panel-title"><span className="fin-panel-icon"><TrendingUp size={16} /></span><div><h2>Динамика поступлений</h2><p>Сравнение плана и факта по датированным операциям</p></div></div><div className="fin-segment" role="group" aria-label="Период графика">{(["week", "month", "year"] as DealPilotFinanceGoalPeriod[]).map((period) => <button type="button" key={period} className={trendPeriod === period ? "selected" : ""} aria-pressed={trendPeriod === period} onClick={() => setTrendPeriod(period)} data-testid={`button-trend-${period}`}>{periodNames[period]}</button>)}</div></header>
        <TrendChart points={chartPoints} />
      </section>
    </div>
    {formError && <div className="fin-global-error" role="alert" data-testid="finance-action-error"><CircleAlert size={15} />{formError}<button type="button" onClick={clearError} aria-label="Скрыть сообщение" data-testid="button-dismiss-finance-error"><X size={14} /></button></div>}
    <section className="fin-panel fin-projects-panel">
      <header className="fin-panel-head fin-projects-head"><div className="fin-panel-title"><span className="fin-panel-icon"><BriefcaseBusiness size={16} /></span><div><h2>Проекты и операции</h2><p>Долг и результат рассчитываются отдельно по каждому проекту</p></div></div><span className="fin-count">{projects.length} {projects.length === 1 ? "проект" : "проектов"}</span></header>
      {!projects.length ? <div className="fin-empty"><span className="fin-empty-mark"><Receipt size={20} /></span><strong>Финансовых проектов пока нет</strong><p>Добавьте проект, чтобы учитывать договорённости, оплаты и расходы. Здесь не создаются тестовые записи.</p><button type="button" className="fin-button primary" onClick={() => setProjectEditor({ project: null, initial: blankProject() })} data-testid="button-add-first-finance-project"><Plus size={15} />Добавить проект</button></div> : <div className="fin-project-list">
        {finance.projectSummaries.map((summary) => {
          const project = summary.project;
          const relatedEntries = entries.filter((entry) => entry.projectId === project.id).sort((a, b) => (b.entryDate ?? b.createdAt).localeCompare(a.entryDate ?? a.createdAt));
          const opened = activeProject === project.id;
          return <article className={`fin-project-card ${opened ? "expanded" : ""}`} key={project.id} data-testid={`finance-project-${project.id}`}>
            <div className="fin-project-main">
              <div className="fin-project-name"><span className="fin-project-index">{String(finance.projectSummaries.indexOf(summary) + 1).padStart(2, "0")}</span><div><h3>{project.name}</h3><div className="fin-project-links">{project.clientName && <span>{project.clientName}</span>}{project.applicationTitle && <span>Заявка · {project.applicationTitle}</span>}{!project.clientName && !project.applicationTitle && <span>Без связей</span>}</div></div></div>
              <div className="fin-project-metric"><span>Договор</span><strong>{rub(project.contractAmount)}</strong></div>
              <div className="fin-project-metric"><span>Получено</span><strong>{rub(summary.receivedIncome)}</strong></div>
              <div className="fin-project-metric"><span>Осталось получить</span><strong className={summary.outstanding ? "fin-debt" : ""}>{rub(summary.outstanding)}</strong></div>
              <div className="fin-project-metric"><span>Результат по операциям</span><strong className={summary.actualResult !== null && summary.actualResult < 0 ? "fin-negative" : ""}>{summary.actualResult === null ? "Нет операций" : rub(summary.actualResult)}</strong></div>
              <div className="fin-project-actions"><button type="button" className="fin-icon-button" onClick={() => beginEditProject(project)} aria-label={`Изменить проект ${project.name}`} title="Изменить проект" data-testid={`button-edit-finance-project-${project.id}`}><Pencil size={15} /></button><button type="button" className="fin-icon-button danger" onClick={() => removeProject(project)} aria-label={`Удалить проект ${project.name}`} title="Удалить проект" disabled={deleteProject.isPending} data-testid={`button-delete-finance-project-${project.id}`}><Trash2 size={15} /></button><button type="button" className="fin-button quiet compact" onClick={() => setActiveProject(opened ? null : project.id)} aria-expanded={opened} data-testid={`button-toggle-finance-project-${project.id}`}>{opened ? "Свернуть" : "Операции"}<ChevronDown size={14} /></button></div>
            </div>
            {project.notes && <p className="fin-project-notes">{project.notes}</p>}
            {opened && <div className="fin-ledger">
              <div className="fin-ledger-heading"><div><strong>Операции</strong><span>{relatedEntries.length}</span></div><button type="button" className="fin-button primary small" onClick={() => { clearError(); setEntryEditor({ projectId: project.id, entry: null, initial: blankEntry() }); }} data-testid={`button-add-finance-entry-${project.id}`}><Plus size={14} />Добавить</button></div>
              {!relatedEntries.length ? <div className="fin-ledger-empty">Операций пока нет. План и полученные платежи можно записывать отдельно.</div> : <div className="fin-entry-list">{relatedEntries.map((entry) => <div className="fin-entry-row" key={entry.id} data-testid={`finance-entry-${entry.id}`}>
                <span className={`fin-entry-symbol ${entry.kind === "income" ? "positive" : entry.kind === "planned_income" ? "planned" : "cost"}`}>{entry.kind === "income" ? <ArrowDownLeft size={15} /> : entry.kind === "planned_income" ? <CalendarDays size={14} /> : <ArrowUpRight size={15} />}</span>
                <div className="fin-entry-copy"><strong>{entry.description || entryLabels[entry.kind]}</strong><span>{entryLabels[entry.kind]} · {dateLabel(entry.entryDate)}</span>{entry.origin === "application_import" && <small className="fin-import-note">Импортировано из заявки: сумма paidAmount. Дата не была передана, поэтому она не указана.</small>}</div>
                <strong className={`fin-entry-amount ${entry.kind === "income" ? "positive" : entry.kind === "planned_income" ? "planned" : "cost"}`}>{entry.kind === "expense" || entry.kind === "commission" ? "−" : "+"}{rub(entry.amount)}</strong>
                 {entry.origin === "manual" ? <div className="fin-entry-actions"><button type="button" className="fin-icon-button" onClick={() => setEntryEditor({ projectId: project.id, entry, initial: { kind: entry.kind, amount: entry.amount, entryDate: entry.entryDate?.slice(0, 10) ?? null, description: entry.description } })} aria-label="Изменить операцию" data-testid={`button-edit-finance-entry-${entry.id}`}><Pencil size={14} /></button><button type="button" className="fin-icon-button danger" onClick={() => removeEntry(entry)} aria-label="Удалить операцию" disabled={deleteEntry.isPending} data-testid={`button-delete-finance-entry-${entry.id}`}><Trash2 size={14} /></button></div> : <span className="fin-entry-locked">из заявки</span>}
              </div>)}</div>}
              {summary.overpaid > 0 && <p className="fin-overpaid">Получено сверх стоимости договора: {rub(summary.overpaid)}.</p>}
              <div className="fin-project-foot"><span>Расходы {rub(summary.expenses)}</span><span>Комиссии {rub(summary.commissions)}</span><span>Прогноз по внесённым данным {summary.projectedResult === null ? "не рассчитан — неизвестна стоимость договора" : rub(summary.projectedResult)}</span></div>
            </div>}
          </article>;
        })}
      </div>}
    </section>
    <section className="fin-panel fin-clients-panel">
      <header className="fin-panel-head"><div className="fin-panel-title"><span className="fin-panel-icon"><BriefcaseBusiness size={16} /></span><div><h2>Сводка по клиентам</h2><p>Сумма проектов с неизвестным договором не включается в расчёт долга</p></div></div></header>
      {!finance.clientSummaries.length ? <div className="fin-client-empty">Сводка появится после добавления проектов.</div> : <div className="fin-client-list">{finance.clientSummaries.map((client) => <article className="fin-client-row" key={client.clientId ?? "unlinked"} data-testid={`finance-client-${client.clientId ?? "unlinked"}`}><div><strong>{client.clientName}</strong><span>{client.projectCount} {client.projectCount === 1 ? "проект" : "проекта"}{client.projectsWithUnknownContractAmount ? ` · ${client.projectsWithUnknownContractAmount} без суммы договора` : ""}</span></div><div><span>Долг</span><strong>{rub(client.outstanding)}</strong></div><div><span>Получено</span><strong>{rub(client.receivedIncome)}</strong></div><div><span>Результат по операциям</span><strong>{client.actualResult === null ? "Нет данных" : rub(client.actualResult)}</strong></div></article>)}</div>}
    </section>
    <footer className="fin-footnote"><span><i />Сохранено в вашем рабочем пространстве</span><span>Все суммы указаны в рублях</span></footer>
     {projectEditor && <ProjectDialog key={projectEditor.project?.id ?? "new"} initial={projectEditor.initial} editing={!!projectEditor.project} clients={clients.map((client) => ({ id: client.id, name: client.name }))} applications={applications.map((application) => ({ id: application.id, title: application.title, organization: application.organization, orderAmount: application.orderAmount, paidAmount: application.paidAmount }))} busy={createProject.isPending || updateProject.isPending} error={formError} onClose={() => setProjectEditor(null)} onSave={saveProject} />}
    {entryEditor && <EntryDialog key={entryEditor.entry?.id ?? `${entryEditor.projectId}-new`} initial={entryEditor.initial} editing={!!entryEditor.entry} projectName={projects.find((project) => project.id === entryEditor.projectId)?.name ?? "Проект"} busy={createEntry.isPending || updateEntry.isPending} error={formError} onClose={() => setEntryEditor(null)} onSave={saveEntry} />}
    {pending && <span className="sr-only" role="status" data-testid="finance-saving-status">Сохраняем изменения</span>}
  </main>;
}
