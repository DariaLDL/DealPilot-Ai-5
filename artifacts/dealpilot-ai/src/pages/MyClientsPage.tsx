import { apiUrl, downloadApiFile } from "../lib/api";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetDealPilotClientsQueryKey,
  useCreateDealPilotClient,
  useCreateDealPilotClientActivity,
  useDeleteDealPilotClient,
  useGetDealPilotApplications,
  useGetDealPilotClients,
  useUpdateDealPilotClient,
  type DealPilotClient,
  type DealPilotClientActivityInput,
  type DealPilotClientInput,
  type DealPilotClientStage,
} from "@workspace/api-client-react";
import { ArrowDownUp, Bell, Briefcase, CalendarClock, Check, ChevronDown, CircleAlert, Clock3, FileText, MessageCircle, Paperclip, Plus, Search, Send, Trash2, UsersRound, X } from "lucide-react";
import {
  calculateClientStageMetrics,
  clientPipelineStages,
  filterClients,
  getClientReminderKind,
  getClientReminderLabel,
  sortClientsByUrgency,
} from "../lib/client-crm";
import { localDateKey } from "../lib/calendar";
import "./my-clients.css";

const emptyClient = (today: string): DealPilotClientInput => ({
  name: "",
  contact: "",
  telegram: "",
  email: "",
  service: "",
  budget: null,
  inquiryDate: today,
  stage: "Новый",
  lastContactDate: null,
  nextContactDate: null,
  reminderSnoozedUntil: null,
  reminderCompletedDate: null,
  linkedApplicationId: null,
  notes: "",
});

const dateLabel = (value: string | null) => value
  ? new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric" })
    .format(new Date(`${value}T12:00:00`))
  : "Не указана";
const moneyLabel = (value: number | null) => value === null
  ? "Не указан"
  : `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)} ₽`;
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Не удалось выполнить запрос. Проверьте соединение и повторите попытку.";

function ClientEditor({
  initial,
  applicationOptions,
  pending,
  error,
  onClose,
  onSave,
}: {
  initial: DealPilotClientInput;
  applicationOptions: { id: string; title: string; organization: string }[];
  pending: boolean;
  error: string;
  onClose: () => void;
  onSave: (data: DealPilotClientInput) => void;
}) {
  const [form, setForm] = useState(initial);
  const set = <K extends keyof DealPilotClientInput>(key: K, value: DealPilotClientInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    onSave({
      ...form,
      name: form.name.trim(),
      contact: form.contact.trim(),
      telegram: form.telegram.trim(),
      email: form.email.trim(),
      service: form.service.trim(),
      notes: form.notes.trim(),
    });
  };
  return <div className="clients-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
    <section className="clients-dialog" role="dialog" aria-modal="true" aria-labelledby="client-editor-title" data-testid="client-editor">
      <header className="clients-dialog-head">
        <div><span className="clients-kicker">КАРТОЧКА КЛИЕНТА</span><h2 id="client-editor-title">{initial.name ? "Редактирование клиента" : "Новый клиент"}</h2></div>
        <button className="clients-icon-button" type="button" onClick={onClose} aria-label="Закрыть" disabled={pending}><X size={18} /></button>
      </header>
      <form className="clients-form" onSubmit={handleSubmit}>
        <label className="clients-field full"><span>Название клиента / компании <i>*</i></span><input autoFocus required maxLength={300} value={form.name} onChange={(event) => set("name", event.target.value)} placeholder="Например, ООО «Север»" data-testid="input-client-name" /></label>
        <label className="clients-field"><span>Контактное лицо</span><input maxLength={300} value={form.contact} onChange={(event) => set("contact", event.target.value)} placeholder="Имя и должность" data-testid="input-client-contact" /></label>
        <label className="clients-field"><span>Telegram</span><input maxLength={300} value={form.telegram} onChange={(event) => set("telegram", event.target.value)} placeholder="@username или ссылка" data-testid="input-client-telegram" /></label>
        <label className="clients-field"><span>Email</span><input type="email" maxLength={254} value={form.email} onChange={(event) => set("email", event.target.value)} placeholder="name@example.ru" data-testid="input-client-email" /></label>
        <label className="clients-field"><span>Услуга / заказ</span><input maxLength={500} value={form.service} onChange={(event) => set("service", event.target.value)} placeholder="Что нужно клиенту" data-testid="input-client-service" /></label>
        <label className="clients-field"><span>Бюджет, ₽</span><input type="number" min="0" step="0.01" value={form.budget ?? ""} onChange={(event) => set("budget", event.target.value === "" ? null : Number(event.target.value))} placeholder="Неизвестно" data-testid="input-client-budget" /></label>
        <label className="clients-field"><span>Дата обращения <i>*</i></span><input type="date" required value={form.inquiryDate} onChange={(event) => set("inquiryDate", event.target.value)} data-testid="input-client-inquiry-date" /></label>
        <label className="clients-field"><span>Последний контакт</span><input type="date" value={form.lastContactDate ?? ""} onChange={(event) => set("lastContactDate", event.target.value || null)} data-testid="input-client-last-contact" /></label>
        <label className="clients-field"><span>Следующий контакт</span><input type="date" value={form.nextContactDate ?? ""} onChange={(event) => set("nextContactDate", event.target.value || null)} data-testid="input-client-next-contact" /></label>
        <label className="clients-field"><span>Этап воронки</span><span className="clients-select"><select value={form.stage} onChange={(event) => set("stage", event.target.value as DealPilotClientStage)} data-testid="select-client-stage">{clientPipelineStages.map((stage) => <option key={stage}>{stage}</option>)}</select><ChevronDown size={14} /></span></label>
        <label className="clients-field full"><span>Связать с записью из «Мои заявки»</span><span className="clients-select"><select value={form.linkedApplicationId ?? ""} onChange={(event) => set("linkedApplicationId", event.target.value || null)} data-testid="select-linked-application"><option value="">Не связывать</option>{applicationOptions.map((application) => <option key={application.id} value={application.id}>{application.title}{application.organization ? ` — ${application.organization}` : ""}</option>)}</select><ChevronDown size={14} /></span><small>Связь ведёт к существующей заявке и не создаёт её копию.</small></label>
        <label className="clients-field full"><span>Заметки</span><textarea rows={3} maxLength={4000} value={form.notes} onChange={(event) => set("notes", event.target.value)} placeholder="Контекст клиента и договорённости" data-testid="input-client-notes" /></label>
        {error && <p className="clients-form-error" role="alert" data-testid="client-save-error"><CircleAlert size={15} />{error}</p>}
        <footer className="clients-dialog-actions">
          <button type="button" className="clients-button secondary" disabled={pending} onClick={onClose}>Отмена</button>
          <button type="submit" className="clients-button primary" disabled={pending || !form.name.trim()} data-testid="button-save-client">{pending ? "Сохраняем…" : <><Check size={15} />Сохранить клиента</>}</button>
        </footer>
      </form>
    </section>
  </div>;
}

function ClientDetail({
  client,
  applicationHref,
  pending,
  activityError,
  onClose,
  onEdit,
  onDelete,
  onAddActivity,
  onSnooze,
  onCompleteReminder,
  onEditContactDate,
}: {
  client: DealPilotClient;
  applicationHref: string | null;
  pending: boolean;
  activityError: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddActivity: (activity: DealPilotClientActivityInput) => Promise<void>;
  onSnooze: () => void;
  onCompleteReminder: () => void;
  onEditContactDate: () => void;
}) {
  const [activityType, setActivityType] = useState<"сообщение" | "комментарий">("сообщение");
  const [activityText, setActivityText] = useState("");
  const [localActivityError, setLocalActivityError] = useState("");
  const reminder = getClientReminderKind(client, localDateKey(new Date()));
  const submitActivity = (event: FormEvent) => {
    event.preventDefault();
    if (!activityText.trim()) return;
    void onAddActivity({ type: activityType, content: activityText.trim() })
      .then(() => { setActivityText(""); setLocalActivityError(""); })
      .catch((error) => setLocalActivityError(errorMessage(error)));
  };
  return <div className="clients-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
    <section className="clients-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="client-detail-title" data-testid="client-detail">
      <header className="clients-dialog-head">
        <div><span className="clients-kicker">КЛИЕНТ · {client.stage.toLocaleUpperCase("ru")}</span><h2 id="client-detail-title">{client.name}</h2></div>
        <button className="clients-icon-button" type="button" onClick={onClose} aria-label="Закрыть карточку"><X size={18} /></button>
      </header>
      <div className="clients-detail-scroll">
        <div className="clients-contact-grid">
          <div><span>Контакт</span><strong>{client.contact || "Не указан"}</strong></div>
          <div><span>Telegram</span><strong>{client.telegram || "Не указан"}</strong></div>
          <div><span>Email</span><strong>{client.email || "Не указан"}</strong></div>
          <div><span>Услуга</span><strong>{client.service || "Не указана"}</strong></div>
          <div><span>Бюджет</span><strong>{moneyLabel(client.budget)}</strong></div>
          <div><span>Дата обращения</span><strong>{dateLabel(client.inquiryDate)}</strong></div>
        </div>
        <section className={`clients-reminder-detail reminder-${reminder}`}>
          <div><span className="clients-kicker">СЛЕДУЮЩИЙ КОНТАКТ</span><strong>{client.nextContactDate ? dateLabel(client.nextContactDate) : "Не запланирован"}</strong><small>{getClientReminderLabel(reminder)}{client.lastContactDate ? ` · последний контакт ${dateLabel(client.lastContactDate)}` : ""}</small></div>
          <div className="clients-inline-actions">
            <button type="button" className="clients-button secondary" onClick={onEditContactDate}><CalendarClock size={14} />Изменить дату</button>
            {client.nextContactDate && <><button type="button" className="clients-button secondary" onClick={onSnooze} disabled={pending}>Напомнить завтра</button><button type="button" className="clients-button secondary" onClick={onCompleteReminder} disabled={pending}><Check size={14} />Выполнено</button></>}
          </div>
        </section>
        {client.linkedApplicationId && applicationHref && <Link className="clients-linked-application" href={applicationHref}><Briefcase size={15} />Открыть связанную запись в «Мои заявки»<span>Без копирования данных</span></Link>}
        {client.notes && <section className="clients-notes"><span className="clients-kicker">ЗАМЕТКИ</span><p>{client.notes}</p></section>}
        <section className="clients-activity">
          <div className="clients-section-heading"><div><span className="clients-kicker">ИСТОРИЯ РАБОТЫ</span><h3>Переписка и комментарии</h3></div><span>{client.activities.length} записей</span></div>
          <form className="clients-activity-form" onSubmit={submitActivity}>
            <div className="clients-activity-toggle" role="group" aria-label="Тип записи">
              <button type="button" aria-pressed={activityType === "сообщение"} className={activityType === "сообщение" ? "active" : ""} onClick={() => setActivityType("сообщение")}><MessageCircle size={13} />Сообщение</button>
              <button type="button" aria-pressed={activityType === "комментарий"} className={activityType === "комментарий" ? "active" : ""} onClick={() => setActivityType("комментарий")}><FileText size={13} />Комментарий</button>
            </div>
            <textarea value={activityText} onChange={(event) => setActivityText(event.target.value)} maxLength={8000} rows={3} placeholder={activityType === "сообщение" ? "Зафиксируйте отправленное или полученное сообщение — оно не отправляется автоматически" : "Добавьте внутренний комментарий"} data-testid="input-client-activity" />
            {(activityError || localActivityError) && <p className="clients-form-error" role="alert">{activityError || localActivityError}</p>}
            <div className="clients-activity-submit"><small>Сообщение только сохраняется в истории CRM.</small><button type="submit" className="clients-button primary" disabled={pending || !activityText.trim()} data-testid="button-add-client-activity"><Send size={13} />Добавить</button></div>
          </form>
          <div className="clients-activity-list">
            {[...client.activities].reverse().map((activity) => <article className={`clients-activity-item activity-${activity.type}`} key={activity.id}>
              <span className="clients-activity-mark">{activity.type === "этап" ? <ArrowDownUp size={13} /> : activity.type === "сообщение" ? <MessageCircle size={13} /> : <FileText size={13} />}</span>
              <div><div className="clients-activity-meta"><strong>{activity.type === "этап" ? "Изменение этапа" : activity.type === "сообщение" ? "Переписка" : activity.type === "ai_text" ? "Черновик AI-продаж" : "Комментарий"}</strong><time>{new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(activity.createdAt))}</time></div><p>{activity.content}</p>{activity.attachments.map((attachment) => <a className="clients-attachment" key={attachment.id} href={apiUrl(`/api/storage/objects${attachment.objectPath.replace(/^\/objects/, "")}`)} onClick={(event) => { event.preventDefault(); void downloadApiFile(`/api/storage/objects${attachment.objectPath.replace(/^\/objects/, "")}`, attachment.name).catch(() => alert("Не удалось скачать файл. Проверьте подключение.")); }}><Paperclip size={13} />{attachment.name}</a>)}</div>
            </article>)}
            {!client.activities.length && <p className="clients-activity-empty">Пока нет записей в истории.</p>}
          </div>
        </section>
        <section className="clients-files">
          <div><Paperclip size={15} /><strong>Файлы клиента</strong></div>
          <p>Прикрепление файлов включается после настройки защищённой загрузки. Переписка и комментарии уже сохраняются в PostgreSQL.</p>
          <button type="button" disabled className="clients-button secondary" title="Для вложений требуется защищённая загрузка"><Plus size={14} />Добавить файл</button>
        </section>
      </div>
      <footer className="clients-dialog-actions detail-actions">
        <button type="button" className="clients-button danger" onClick={onDelete} disabled={pending} data-testid="button-delete-client"><Trash2 size={14} />Удалить</button>
        <button type="button" className="clients-button secondary" onClick={onClose}>Закрыть</button>
        <button type="button" className="clients-button primary" onClick={onEdit}><Check size={15} />Редактировать</button>
      </footer>
    </section>
  </div>;
}

export default function MyClientsPage() {
  const queryClient = useQueryClient();
  const clientsQuery = useGetDealPilotClients();
  const applicationsQuery = useGetDealPilotApplications();
  const createClient = useCreateDealPilotClient();
  const updateClient = useUpdateDealPilotClient();
  const deleteClient = useDeleteDealPilotClient();
  const createActivity = useCreateDealPilotClientActivity();
  const today = localDateKey(new Date());
  const clients = clientsQuery.data?.clients ?? [];
  const applications = applicationsQuery.data?.applications ?? [];
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [reminderFilter, setReminderFilter] = useState("");
  const [sort, setSort] = useState<"urgency" | "newest" | "budget">("urgency");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inlineDateEdit, setInlineDateEdit] = useState(false);
  const [actionError, setActionError] = useState("");
  const [activityError, setActivityError] = useState("");
  const selected = clients.find((client) => client.id === selectedId) ?? null;
  const editing = clients.find((client) => client.id === editId) ?? null;
  const stageMetrics = useMemo(() => calculateClientStageMetrics(clients), [clients]);
  const attentionCount = clients.filter((client) => {
    const kind = getClientReminderKind(client, today);
    return kind === "overdue" || kind === "today";
  }).length;
  const visibleClients = useMemo(() => {
    const filtered = filterClients(clients, { query: search, stage: stageFilter, reminder: reminderFilter, today });
    if (sort === "budget") return [...filtered].sort((a, b) => (b.budget ?? -1) - (a.budget ?? -1));
    if (sort === "newest") return [...filtered].sort((a, b) => b.inquiryDate.localeCompare(a.inquiryDate));
    return sortClientsByUrgency(filtered, today);
  }, [clients, search, stageFilter, reminderFilter, sort, today]);
  const pending = createClient.isPending || updateClient.isPending || deleteClient.isPending || createActivity.isPending;
  const currentError = actionError || (createClient.isError ? errorMessage(createClient.error) : updateClient.isError ? errorMessage(updateClient.error) : deleteClient.isError ? errorMessage(deleteClient.error) : "");
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: getGetDealPilotClientsQueryKey() });
  const toInput = (client: DealPilotClient): DealPilotClientInput => ({
    name: client.name,
    contact: client.contact,
    telegram: client.telegram,
    email: client.email,
    service: client.service,
    budget: client.budget,
    inquiryDate: client.inquiryDate,
    stage: client.stage,
    lastContactDate: client.lastContactDate,
    nextContactDate: client.nextContactDate,
    reminderSnoozedUntil: client.reminderSnoozedUntil,
    reminderCompletedDate: client.reminderCompletedDate,
    linkedApplicationId: client.linkedApplicationId,
    notes: client.notes,
  });
  const save = (data: DealPilotClientInput) => {
    setActionError("");
    if (editing) {
      updateClient.mutate({ clientId: editing.id, data }, {
        onSuccess: () => { invalidate(); setEditorOpen(false); setEditId(null); },
        onError: (error) => setActionError(errorMessage(error)),
      });
    } else {
      createClient.mutate({ data }, {
        onSuccess: (created) => { invalidate(); setEditorOpen(false); setSelectedId(created.id); },
        onError: (error) => setActionError(errorMessage(error)),
      });
    }
  };
  const savePatch = (client: DealPilotClient, patch: Partial<DealPilotClientInput>) => {
    setActionError("");
    updateClient.mutate({ clientId: client.id, data: { ...toInput(client), ...patch } }, {
      onSuccess: invalidate,
      onError: (error) => setActionError(errorMessage(error)),
    });
  };
  const addActivity = async (activity: DealPilotClientActivityInput): Promise<void> => {
    if (!selected) return;
    setActivityError("");
    try {
      await createActivity.mutateAsync({ clientId: selected.id, data: activity });
      invalidate();
    } catch (error) {
      setActivityError(errorMessage(error));
      throw error;
    }
  };
  const removeClient = (client: DealPilotClient) => {
    if (!window.confirm(`Удалить карточку «${client.name}» вместе с её историей?`)) return;
    setActionError("");
    deleteClient.mutate({ clientId: client.id }, {
      onSuccess: () => { invalidate(); setSelectedId(null); },
      onError: (error) => setActionError(errorMessage(error)),
    });
  };
  const snooze = (client: DealPilotClient) => {
    const tomorrow = new Date(`${today}T12:00:00`);
    tomorrow.setDate(tomorrow.getDate() + 1);
    savePatch(client, { reminderSnoozedUntil: localDateKey(tomorrow), reminderCompletedDate: null });
  };
  const completeReminder = (client: DealPilotClient) => savePatch(client, {
    nextContactDate: null,
    reminderSnoozedUntil: null,
    reminderCompletedDate: today,
  });

  if (clientsQuery.isLoading) return <div className="my-clients-page clients-state">Загружаем клиентов…</div>;
  if (clientsQuery.isError) return <div className="my-clients-page clients-state error"><CircleAlert size={18} />{errorMessage(clientsQuery.error)}<button className="clients-button primary" onClick={() => void clientsQuery.refetch()}>Повторить</button></div>;

  return <div className="my-clients-page page-enter">
    <header className="clients-heading">
      <div><span className="clients-kicker">ФРИЛАНС · CRM</span><h1>Мои клиенты</h1><p>Ведите клиентов и заказы в одной воронке. История, напоминания и этапы сохраняются в рабочем пространстве.</p></div>
      <button type="button" className="clients-button primary" onClick={() => { setActionError(""); setEditId(null); setEditorOpen(true); }} data-testid="button-add-client"><Plus size={16} />Новый клиент</button>
    </header>

    <section className="clients-topline">
      <div className="clients-top-kpi"><span className="clients-kpi-icon"><UsersRound size={15} /></span><div><strong>{clients.length}</strong><small>Всего клиентов</small></div></div>
      <div className="clients-top-kpi"><span className="clients-kpi-icon follow-up"><Bell size={15} /></span><div><strong>{attentionCount}</strong><small>Требуют внимания</small></div></div>
      <div className="clients-top-note"><i />Воронка считается по истории этапов, а не по количеству смен статуса.</div>
    </section>

    <section className="clients-funnel" aria-label="Конверсия по этапам" data-testid="client-funnel">
      <div className="clients-section-heading"><div><span className="clients-kicker">КОНВЕРСИЯ</span><h2>Воронка клиентов</h2></div><span>Переход с предыдущего этапа</span></div>
      <div className="clients-funnel-grid">
        {stageMetrics.map((metric, index) => <div className="clients-funnel-stage" key={metric.stage} data-testid={`client-funnel-${index}`}>
          <div><span>{String(index + 1).padStart(2, "0")}</span><strong>{metric.reached}</strong></div>
          <b>{metric.stage}</b>
          <small>{index === 0 ? "100% от базы" : `${metric.conversionPercent}% от предыдущего`}</small>
          <i style={{ width: `${metric.reached ? Math.max(8, metric.reached / Math.max(1, clients.length) * 100) : 0}%` }} />
        </div>)}
      </div>
      {!clients.length && <p className="clients-empty-hint">Добавьте первого клиента — здесь появится конверсия по этапам.</p>}
    </section>

    <section className="clients-panel">
      <div className="clients-panel-heading"><div><h2>Клиентская база</h2><p>{visibleClients.length} из {clients.length} карточек</p></div><span className="clients-sort-note"><Clock3 size={14} />СРОЧНЫЕ КОНТАКТЫ СВЕРХУ</span></div>
      <div className="clients-filters">
        <label className="clients-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Название, контакт, услуга…" aria-label="Поиск клиентов" data-testid="input-search-clients" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Очистить"><X size={13} /></button>}</label>
        <label className="clients-filter"><span className="sr-only">Фильтр по этапу</span><select value={stageFilter} onChange={(event) => setStageFilter(event.target.value)} data-testid="filter-client-stage"><option value="">Все этапы</option>{clientPipelineStages.map((stage) => <option key={stage}>{stage}</option>)}</select><ChevronDown size={13} /></label>
        <label className="clients-filter"><span className="sr-only">Фильтр напоминаний</span><select value={reminderFilter} onChange={(event) => setReminderFilter(event.target.value)} data-testid="filter-client-reminder"><option value="">Все напоминания</option><option value="today">Ответить сегодня</option><option value="overdue">Просрочено</option><option value="planned">Запланировано</option><option value="none">Без напоминания</option></select><ChevronDown size={13} /></label>
        <label className="clients-filter"><span className="sr-only">Сортировка</span><select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} data-testid="sort-clients"><option value="urgency">Сортировать по срочности</option><option value="newest">Сначала новые</option><option value="budget">По бюджету</option></select><ChevronDown size={13} /></label>
      </div>
      {currentError && <div className="clients-feedback error" role="alert" data-testid="client-action-error"><CircleAlert size={14} />{currentError}</div>}
      <div className="clients-table-wrap">
        <table className="clients-table">
          <thead><tr><th>КЛИЕНТ</th><th>УСЛУГА</th><th>БЮДЖЕТ</th><th>ЭТАП</th><th>СЛЕДУЮЩИЙ КОНТАКТ</th><th>НАПОМИНАНИЕ</th><th /></tr></thead>
          <tbody>
            {visibleClients.map((client) => {
              const reminder = getClientReminderKind(client, today);
              return <tr key={client.id} data-testid={`client-row-${client.id}`} onClick={() => { setSelectedId(client.id); setActionError(""); }}>
                <td><button type="button" className="clients-name-button" onClick={(event) => { event.stopPropagation(); setSelectedId(client.id); }}><strong>{client.name}</strong><span>{client.contact || client.email || client.telegram || "Контакт не указан"}</span></button></td>
                <td>{client.service || "Не указана"}</td>
                <td className="client-budget">{moneyLabel(client.budget)}</td>
                <td><label className="clients-stage-inline"><span className="sr-only">Этап клиента</span><select value={client.stage} onClick={(event) => event.stopPropagation()} onChange={(event) => savePatch(client, { stage: event.target.value as DealPilotClientStage })} data-testid={`select-client-stage-${client.id}`}>{clientPipelineStages.map((stage) => <option key={stage}>{stage}</option>)}</select><ChevronDown size={12} /></label></td>
                <td>{dateLabel(client.nextContactDate)}</td>
                <td><span className={`clients-reminder-chip reminder-chip-${reminder}`}>{getClientReminderLabel(reminder)}</span></td>
                <td><button className="clients-row-open" type="button" onClick={(event) => { event.stopPropagation(); setSelectedId(client.id); }}>Открыть</button></td>
              </tr>;
            })}
            {!visibleClients.length && <tr><td colSpan={7}><div className="clients-empty"><div><UsersRound size={19} /></div><strong>{clients.length ? "Клиентов по этим условиям не найдено" : "Добавьте первого клиента"}</strong><p>{clients.length ? "Измените фильтр или поисковый запрос." : "Создайте карточку, чтобы начать вести фриланс-заказы."}</p>{!clients.length && <button className="clients-button primary" onClick={() => setEditorOpen(true)}><Plus size={15} />Новый клиент</button>}</div></td></tr>}
          </tbody>
        </table>
      </div>
      <div className="clients-mobile-list" data-testid="clients-mobile-list">
        {visibleClients.map((client) => {
          const reminder = getClientReminderKind(client, today);
          return <article className="clients-mobile-card" key={client.id} data-testid={`client-mobile-card-${client.id}`} onClick={() => setSelectedId(client.id)}>
            <header><div><strong>{client.name}</strong><span>{client.contact || client.email || client.telegram || "Контакт не указан"}</span></div><span className={`clients-reminder-chip reminder-chip-${reminder}`}>{getClientReminderLabel(reminder)}</span></header>
            <div className="clients-mobile-details">
              <div><span>Услуга</span><strong>{client.service || "Не указана"}</strong></div>
              <div><span>Бюджет</span><strong>{moneyLabel(client.budget)}</strong></div>
              <div><span>Следующий контакт</span><strong>{dateLabel(client.nextContactDate)}</strong></div>
              <div><span>Этап</span><label className="clients-stage-inline"><span className="sr-only">Этап клиента</span><select value={client.stage} onClick={(event) => event.stopPropagation()} onChange={(event) => savePatch(client, { stage: event.target.value as DealPilotClientStage })} data-testid={`mobile-select-client-stage-${client.id}`}>{clientPipelineStages.map((stage) => <option key={stage}>{stage}</option>)}</select><ChevronDown size={12} /></label></div>
            </div>
            <button type="button" className="clients-mobile-open" onClick={(event) => { event.stopPropagation(); setSelectedId(client.id); }}>Открыть карточку</button>
          </article>;
        })}
        {!visibleClients.length && <div className="clients-empty mobile-empty"><div><UsersRound size={19} /></div><strong>{clients.length ? "Клиентов по этим условиям не найдено" : "Добавьте первого клиента"}</strong><p>{clients.length ? "Измените фильтр или поисковый запрос." : "Создайте карточку, чтобы начать вести фриланс-заказы."}</p>{!clients.length && <button className="clients-button primary" onClick={() => setEditorOpen(true)}><Plus size={15} />Новый клиент</button>}</div>}
      </div>
    </section>

    {editorOpen && <ClientEditor
      key={editing?.id ?? "new-client"}
      initial={editing ? {
        ...toInput(editing),
        reminderSnoozedUntil: editing.reminderSnoozedUntil,
        reminderCompletedDate: editing.reminderCompletedDate,
      } : emptyClient(today)}
      applicationOptions={applications.map(({ id, title, organization }) => ({ id, title, organization }))}
      pending={createClient.isPending || updateClient.isPending}
      error={currentError}
      onClose={() => { setEditorOpen(false); setEditId(null); }}
      onSave={save}
    />}
    {selected && !editorOpen && <ClientDetail
      client={selected}
      applicationHref={selected.linkedApplicationId ? `/my-applications?open=${encodeURIComponent(selected.linkedApplicationId)}` : null}
      pending={pending}
      activityError={activityError}
      onClose={() => { setSelectedId(null); setInlineDateEdit(false); }}
      onEdit={() => { setActionError(""); setEditId(selected.id); setEditorOpen(true); }}
      onDelete={() => removeClient(selected)}
      onAddActivity={addActivity}
      onSnooze={() => snooze(selected)}
      onCompleteReminder={() => completeReminder(selected)}
      onEditContactDate={() => setInlineDateEdit((value) => !value)}
    />}
    {selected && inlineDateEdit && !editorOpen && <div className="clients-date-popover" data-testid="client-date-popover">
      <label>Следующий контакт<input id="inline-contact-date" type="date" defaultValue={selected.nextContactDate ?? ""} /></label>
      <button className="clients-button primary" onClick={() => {
        const value = (document.getElementById("inline-contact-date") as HTMLInputElement | null)?.value || null;
        savePatch(selected, { nextContactDate: value, reminderSnoozedUntil: null, reminderCompletedDate: null });
        setInlineDateEdit(false);
      }}><Check size={14} />Сохранить</button>
      <button type="button" className="clients-icon-button" onClick={() => setInlineDateEdit(false)} aria-label="Отмена"><X size={15} /></button>
    </div>}
  </div>;
}
