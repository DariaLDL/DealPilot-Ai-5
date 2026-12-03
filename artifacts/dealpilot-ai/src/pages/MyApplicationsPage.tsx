import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useSearch } from 'wouter';
import {
  useCreateDealPilotApplication,
  useDeleteDealPilotApplication,
  useGetDealPilotApplications,
  useGetDealPilotFinancialAssessment,
  useUpdateDealPilotApplication,
  getGetDealPilotApplicationsQueryKey,
  getGetDealPilotFinancialAssessmentQueryKey,
  type DealPilotApplication,
  type DealPilotApplicationInput,
} from '@workspace/api-client-react';
import {
  addCalendarDays,
  applicationInput,
  calendarDateInputValue,
  countApplications,
  filterApplications,
  getApplicationReminderGroups,
  getApplicationReminder,
  getApplicationDeadline,
  getApplicationsRequiringAttention,
  localToday,
} from '../lib/my-applications';
import { calculateApplicationAnalytics, type ApplicationAnalyticsPeriod } from '../lib/application-analytics';
import {
  initialApplicationChecklist,
  newApplicationChecklistItem,
} from '../lib/application-preparation';
import { calculateFinancialAssessment } from '../lib/financial-assessment';
import ApplicationAnalyticsTab from '../components/ApplicationAnalyticsTab';
import { ArrowUpRight, Bell, CalendarDays, Check, ChevronDown, CircleAlert, Clock3, ExternalLink, FilePlus2, FilterX, MessageCircle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { PROCUREMENT_APPLICATION_DRAFT_KEY, procurementApplicationHref } from '../lib/procurement-application';
import './my-applications.css';

const categories: DealPilotApplicationInput['category'][] = [
  'Вакансия', 'Фриланс-заказ', 'Кастинг', 'Олимпиада', 'Мероприятие', 'Закупка', 'Другое',
];
const statuses: DealPilotApplicationInput['status'][] = [
  'Найдено', 'Отправлено', 'Ожидаю ответа', 'В работе', 'Успешно', 'Отказ',
];
const blankForm = (): DealPilotApplicationInput => ({
  title: '',
  category: 'Вакансия',
  organization: '',
  link: '',
  status: 'Найдено',
  sentDate: null,
  lastContactDate: null,
  deadlineDate: null,
  nextActionText: '',
  nextActionDate: null,
  reminderSnoozedUntil: null,
  reminderCompletedDate: null,
  orderAmount: null,
  paidAmount: null,
  responseDate: null,
  responseResult: null,
  completionDate: null,
  comment: '',
  procurementNumber: null,
  procurementAmount: null,
  procurementCurrency: null,
  procurementDeadline: null,
  linkedProcurementSource: null,
  linkedProcurementId: null,
  preparationChecklist: initialApplicationChecklist(),
  participationDecision: null,
  participationReason: '',
});
const formatDate = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(year, month - 1, day));
};
const errorMessage = (error: unknown) => error instanceof Error
  ? error.message
  : 'Не удалось выполнить действие. Проверьте соединение и попробуйте ещё раз.';
const rub = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
const percentage = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const statusClass = (status: DealPilotApplication['status']) => ({
  'Найдено': 'found',
  'Отправлено': 'sent',
  'Ожидаю ответа': 'waiting',
  'В работе': 'working',
  'Успешно': 'success',
  'Отказ': 'declined',
}[status]);

function ApplicationForm({
  initial,
  editing,
  pending,
  saveError,
  onClose,
  onSubmit,
}: {
  initial: DealPilotApplicationInput;
  editing: boolean;
  pending: boolean;
  saveError: string;
  onClose: () => void;
  onSubmit: (data: DealPilotApplicationInput) => void;
}) {
  const [form, setForm] = useState<DealPilotApplicationInput>(() => ({
    ...initial,
    sentDate: calendarDateInputValue(initial.sentDate),
    lastContactDate: calendarDateInputValue(initial.lastContactDate),
    deadlineDate: calendarDateInputValue(initial.deadlineDate ?? initial.procurementDeadline),
    nextActionText: initial.nextActionText ?? '',
    nextActionDate: calendarDateInputValue(initial.nextActionDate),
    reminderSnoozedUntil: calendarDateInputValue(initial.reminderSnoozedUntil ?? null),
    reminderCompletedDate: calendarDateInputValue(initial.reminderCompletedDate ?? null),
    responseDate: calendarDateInputValue(initial.responseDate),
    completionDate: calendarDateInputValue(initial.completionDate),
    procurementDeadline: calendarDateInputValue(initial.procurementDeadline),
  }));
  const [validationError, setValidationError] = useState('');
  const [preparationChecklist, setPreparationChecklist] = useState(() =>
    initialApplicationChecklist(initial.preparationChecklist),
  );
  const [participationDecision, setParticipationDecision] = useState(initial.participationDecision ?? null);
  const [participationReason, setParticipationReason] = useState(initial.participationReason ?? '');
  const financialQueryEnabled = Boolean(initial.linkedProcurementSource && initial.linkedProcurementId);
  const financialQuery = useGetDealPilotFinancialAssessment(initial.linkedProcurementId ?? '', {
    query: {
      queryKey: getGetDealPilotFinancialAssessmentQueryKey(initial.linkedProcurementId ?? ''),
      enabled: financialQueryEnabled,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  });
  const savedBaseScenario = financialQuery.data?.scenarios.find((scenario) => scenario.scenarioType === 'base');
  const financialSummary = savedBaseScenario ? calculateFinancialAssessment(savedBaseScenario) : null;
  const setField = <K extends keyof DealPilotApplicationInput>(key: K, value: DealPilotApplicationInput[K]) => {
    const resetReminder = (key === 'lastContactDate' || key === 'nextActionDate')
      && form[key] !== value;
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(resetReminder ? { reminderSnoozedUntil: null, reminderCompletedDate: null } : {}),
    }));
    setValidationError('');
  };
  const setStatus = (value: DealPilotApplicationInput['status']) => {
    setForm((current) => ({
      ...current,
      status: value,
      reminderSnoozedUntil: null,
      reminderCompletedDate: null,
      ...(current.status === 'Найдено' && value !== 'Найдено' && !current.sentDate
        ? { sentDate: localToday() }
        : {}),
    }));
    setValidationError('');
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      setValidationError('Добавьте название — без него запись не сохранится.');
      return;
    }
    if (preparationChecklist.some((item) => !item.text.trim())) {
      setValidationError('Заполните или удалите пустые пункты чек-листа.');
      return;
    }
    const link = form.link.trim();
    if (link) {
      try {
        const parsed = new URL(link);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error();
      } catch {
        setValidationError('Ссылка должна начинаться с http:// или https://.');
        return;
      }
    }
    onSubmit({
      ...form,
      title,
      organization: form.organization.trim(),
      link,
      comment: form.comment.trim(),
      sentDate: form.sentDate || null,
      lastContactDate: form.lastContactDate || null,
      deadlineDate: form.deadlineDate || null,
      nextActionText: form.nextActionText.trim(),
      nextActionDate: form.nextActionDate || null,
      reminderSnoozedUntil: form.reminderSnoozedUntil || null,
      reminderCompletedDate: form.reminderCompletedDate || null,
      orderAmount: form.orderAmount,
      paidAmount: form.paidAmount,
      responseDate: form.responseDate || null,
      responseResult: form.responseResult,
      completionDate: form.completionDate || null,
      procurementNumber: form.procurementNumber?.trim() || null,
      procurementAmount: form.procurementAmount,
      procurementCurrency: form.procurementCurrency?.trim() || null,
      procurementDeadline: form.category === 'Закупка'
        ? form.deadlineDate || null
        : form.procurementDeadline || null,
      linkedProcurementSource: form.linkedProcurementSource,
      linkedProcurementId: form.linkedProcurementId,
      preparationChecklist,
      participationDecision,
      participationReason: participationReason.trim(),
    });
  };
  const updateChecklistItem = (
    id: string,
    changes: Partial<DealPilotApplicationInput['preparationChecklist'][number]>,
  ) => {
    setPreparationChecklist((items) => items.map((item) => item.id === id ? { ...item, ...changes } : item));
    setValidationError('');
  };

  return <div className="application-overlay" onMouseDown={(event) => {
    if (event.target === event.currentTarget && !pending) onClose();
  }}>
    <section className="application-dialog" role="dialog" aria-modal="true" aria-labelledby="application-form-title">
      <header className="application-dialog-head">
        <div><span className="application-eyebrow">{editing ? 'ИЗМЕНИТЬ ЗАПИСЬ' : initial.category === 'Закупка' ? 'ЗАЯВКА ИЗ ЗАКУПКИ' : 'НОВАЯ ЗАПИСЬ'}</span>
          <h2 id="application-form-title">{editing ? 'Редактирование' : initial.category === 'Закупка' ? 'Новая заявка на закупку' : 'Добавить возможность'}</h2>
        </div>
        <button type="button" className="app-icon-button" onClick={onClose} disabled={pending} aria-label="Закрыть форму" data-testid="button-close-application-form"><X size={18} /></button>
      </header>
      <form onSubmit={submit} className="application-form">
        <label className="application-field application-field-wide"><span>Название <i>*</i></span>
          <input autoFocus maxLength={300} required value={form.title} onChange={(event) => setField('title', event.target.value)} placeholder="Например, менеджер проектов" data-testid="input-application-title" />
        </label>
        <label className="application-field"><span>Тип возможности</span>
          <span className="application-select"><select value={form.category} onChange={(event) => setField('category', event.target.value as DealPilotApplicationInput['category'])} data-testid="select-application-category">
            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select><ChevronDown size={15} /></span>
        </label>
        <label className="application-field"><span>Статус</span>
          <span className="application-select"><select value={form.status} onChange={(event) => setStatus(event.target.value as DealPilotApplicationInput['status'])} data-testid="select-application-status">
            {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select><ChevronDown size={15} /></span>
        </label>
        <label className="application-field application-field-wide"><span>Компания или заказчик</span>
          <input maxLength={300} value={form.organization} onChange={(event) => setField('organization', event.target.value)} placeholder="Кто разместил возможность" data-testid="input-application-organization" />
        </label>
        <label className="application-field application-field-wide"><span>Ссылка на возможность</span>
          <input type="url" inputMode="url" maxLength={2048} value={form.link} onChange={(event) => setField('link', event.target.value)} placeholder="https://…" data-testid="input-application-link" />
        </label>
        {form.linkedProcurementSource && form.linkedProcurementId && <div className="application-field-section application-field-wide application-source-link">
          <Link href={procurementApplicationHref(form.linkedProcurementSource, form.linkedProcurementId)} data-testid="link-linked-procurement">Открыть исходную закупку <ArrowUpRight size={14} /></Link>
        </div>}
        {form.category === 'Закупка' && <>
          <div className="application-field-section application-field-wide">
            <strong>Данные закупки</strong><small>Подставленные значения можно изменить до сохранения. Неизвестные данные остаются пустыми.</small>
          </div>
          <label className="application-field application-field-wide"><span>Номер закупки</span>
            <input maxLength={200} value={form.procurementNumber ?? ''} onChange={(event) => setField('procurementNumber', event.target.value || null)} placeholder="Не указан" data-testid="input-application-procurement-number" />
          </label>
          <label className="application-field"><span>Сумма закупки</span>
            <input type="number" min="0" max="999999999999.99" step="0.01" inputMode="decimal" value={form.procurementAmount ?? ''} onChange={(event) => setField('procurementAmount', event.target.value === '' ? null : Number(event.target.value))} placeholder="Не указана" data-testid="input-application-procurement-amount" />
          </label>
          <label className="application-field"><span>Валюта</span>
            <input maxLength={12} value={form.procurementCurrency ?? ''} onChange={(event) => setField('procurementCurrency', event.target.value || null)} placeholder="Не указана" data-testid="input-application-procurement-currency" />
          </label>
        </>}
        <div className="application-field-section application-field-wide">
          <strong>Сроки и следующий шаг</strong><small>Срок подачи и ваше действие — отдельные даты. Без даты срок не предполагается.</small>
        </div>
        <label className="application-field"><span>Срок подачи</span>
          <input type="date" value={form.deadlineDate ?? ''} onChange={(event) => setField('deadlineDate', event.target.value || null)} data-testid="input-application-deadline-date" />
        </label>
        <label className="application-field"><span>Дата следующего действия</span>
          <input type="date" value={form.nextActionDate ?? ''} onChange={(event) => setField('nextActionDate', event.target.value || null)} data-testid="input-application-next-action-date" />
        </label>
        <label className="application-field application-field-wide"><span>Следующее действие</span>
          <input maxLength={300} value={form.nextActionText ?? ''} onChange={(event) => setField('nextActionText', event.target.value)} placeholder="Например, запросить документы или проверить смету" data-testid="input-application-next-action-text" />
        </label>
        <div className="application-field-section application-field-wide">
          <strong>Данные для аналитики</strong><small>Необязательно · дата отправки ставится при смене статуса с «Найдено»</small>
        </div>
        <label className="application-field"><span>Дата отправки</span>
          <input type="date" value={form.sentDate ?? ''} onChange={(event) => setField('sentDate', event.target.value || null)} data-testid="input-application-sent-date" />
        </label>
        <label className="application-field"><span>Дата последнего контакта <small>необязательно</small></span>
          <input type="date" value={form.lastContactDate ?? ''} onChange={(event) => setField('lastContactDate', event.target.value || null)} data-testid="input-application-last-contact-date" />
        </label>
        <label className="application-field"><span>Дата получения ответа</span>
          <input type="date" value={form.responseDate ?? ''} onChange={(event) => setField('responseDate', event.target.value || null)} data-testid="input-application-response-date" />
        </label>
        <label className="application-field"><span>Результат ответа</span>
          <span className="application-select"><select value={form.responseResult ?? ''} onChange={(event) => setField('responseResult', (event.target.value || null) as DealPilotApplicationInput['responseResult'])} data-testid="select-application-response-result">
            <option value="">Не указан</option><option value="Положительный">Положительный</option><option value="Отрицательный">Отрицательный</option><option value="Нейтральный">Нейтральный</option>
          </select><ChevronDown size={15} /></span>
        </label>
        <label className="application-field"><span>Дата завершения</span>
          <input type="date" value={form.completionDate ?? ''} onChange={(event) => setField('completionDate', event.target.value || null)} data-testid="input-application-completion-date" />
        </label>
        {form.category === 'Фриланс-заказ' && <>
          <label className="application-field"><span>Сумма заказа, ₽</span>
            <input type="number" min="0" max="999999999999.99" step="0.01" inputMode="decimal" value={form.orderAmount ?? ''} onChange={(event) => setField('orderAmount', event.target.value === '' ? null : Number(event.target.value))} data-testid="input-application-order-amount" />
          </label>
          <label className="application-field"><span>Получено, ₽</span>
            <input type="number" min="0" max="999999999999.99" step="0.01" inputMode="decimal" value={form.paidAmount ?? ''} onChange={(event) => setField('paidAmount', event.target.value === '' ? null : Number(event.target.value))} data-testid="input-application-paid-amount" />
          </label>
        </>}
        <div className="application-field-section application-field-wide">
          <strong>Подготовка заявки</strong>
          <small>Отмечайте готовые шаги и оставляйте комментарии к каждому пункту.</small>
        </div>
        <div className="application-checklist application-field-wide" data-testid="application-preparation-checklist">
          {preparationChecklist.map((item, index) => <div className="application-checklist-item" key={item.id} data-testid={`preparation-item-${item.id}`}>
            <label className="application-checklist-row">
              <input
                type="checkbox"
                checked={item.completed}
                onChange={(event) => updateChecklistItem(item.id, { completed: event.target.checked })}
                aria-label={`Отметить: ${item.text || `пункт ${index + 1}`}`}
                data-testid={`preparation-check-${item.id}`}
              />
              <input
                type="text"
                value={item.text}
                maxLength={300}
                onChange={(event) => updateChecklistItem(item.id, { text: event.target.value })}
                placeholder="Название пункта"
                aria-label={`Название пункта ${index + 1}`}
                data-testid={`preparation-text-${item.id}`}
              />
              <button type="button" className="application-checklist-remove" onClick={() => { setPreparationChecklist((items) => items.filter((current) => current.id !== item.id)); setValidationError(''); }} aria-label={`Удалить пункт ${index + 1}`} data-testid={`preparation-remove-${item.id}`}><Trash2 size={14} /></button>
            </label>
            <input
              className="application-checklist-comment"
              type="text"
              value={item.comment}
              maxLength={1000}
              onChange={(event) => updateChecklistItem(item.id, { comment: event.target.value })}
              placeholder="Комментарий к пункту (необязательно)"
              aria-label={`Комментарий к пункту ${index + 1}`}
              data-testid={`preparation-comment-${item.id}`}
            />
          </div>)}
          <button type="button" className="app-button app-button-quiet application-checklist-add" onClick={() => { setPreparationChecklist((items) => [...items, newApplicationChecklistItem()]); setValidationError(''); }} disabled={preparationChecklist.length >= 30} data-testid="preparation-add-item"><Plus size={14} />Добавить пункт</button>
        </div>
        <div className="application-field-section application-field-wide">
          <strong>Решение об участии</strong>
          <small>Решение принимает пользователь; это поле не меняет оценку соответствия закупки.</small>
        </div>
        <label className="application-field application-field-wide"><span>Ваше решение</span>
          <span className="application-select"><select value={participationDecision ?? ''} onChange={(event) => setParticipationDecision((event.target.value || null) as typeof participationDecision)} data-testid="select-participation-decision">
            <option value="">Не принято</option><option value="Участвуем">Участвуем</option><option value="Нужно уточнить">Нужно уточнить</option><option value="Пропускаем">Пропускаем</option>
          </select><ChevronDown size={15} /></span>
        </label>
        <label className="application-field application-field-wide"><span>Причина решения</span>
          <textarea rows={2} maxLength={2000} value={participationReason} onChange={(event) => setParticipationReason(event.target.value)} placeholder="Укажите, почему принято это решение" data-testid="input-participation-reason" />
        </label>
        {financialQueryEnabled && <section className="application-linked-finance application-field-wide" aria-label="Финансовый расчёт закупки" data-testid="application-linked-finance">
          <div className="application-linked-finance-heading">
            <div><strong>Расчёт связанной закупки</strong><small>Базовый сценарий из финансового модуля</small></div>
            <Link href={procurementApplicationHref(initial.linkedProcurementSource!, initial.linkedProcurementId!, 'finance')} data-testid="link-application-financial-calculation">Открыть расчёт <ArrowUpRight size={13} /></Link>
          </div>
          {financialQuery.isLoading
            ? <p className="application-linked-finance-note">Загружаем сохранённый расчёт…</p>
            : financialQuery.isError
              ? <p className="application-linked-finance-note is-error">Не удалось загрузить расчёт связанной закупки.</p>
              : !savedBaseScenario
                ? <p className="application-linked-finance-note">Расчёт ещё не сохранён.</p>
                : <div className="application-linked-finance-results">
                  <div><span>Актуальная прибыль</span><strong className={financialSummary?.potentialProfit !== null && financialSummary?.potentialProfit !== undefined && financialSummary.potentialProfit < 0 ? 'is-loss' : ''}>{financialSummary?.potentialProfit === null || financialSummary?.potentialProfit === undefined ? 'Нет данных' : rub.format(financialSummary.potentialProfit)}</strong></div>
                  <div><span>Рентабельность по выручке</span><strong>{financialSummary?.revenueMarginPercent === null || financialSummary?.revenueMarginPercent === undefined ? 'Нет данных' : `${percentage.format(financialSummary.revenueMarginPercent)}%`}</strong></div>
                </div>}
        </section>}
        <label className="application-field application-field-wide"><span>Заметка</span>
          <textarea rows={3} maxLength={4000} value={form.comment} onChange={(event) => setField('comment', event.target.value)} placeholder="Что важно помнить или сделать дальше" data-testid="input-application-comment" />
        </label>
        {validationError && <p className="application-validation" role="alert" data-testid="application-form-validation"><CircleAlert size={15} />{validationError}</p>}
        {saveError && <p className="application-validation" role="alert" data-testid="application-save-error"><CircleAlert size={15} />{saveError}</p>}
        <footer className="application-form-actions">
          <button type="button" className="app-button app-button-quiet" onClick={onClose} disabled={pending}>Отмена</button>
          <button type="submit" className="app-button app-button-primary" disabled={pending} data-testid="button-save-application">
            {pending ? 'Сохраняем…' : <><Check size={16} />Сохранить запись</>}
          </button>
        </footer>
      </form>
    </section>
  </div>;
}

function ReminderQueueSection({
  kind,
  title,
  description,
  items,
  emptyText,
  onOpen,
  onSnooze,
  onComplete,
  savingId,
}: {
  kind: 'today' | 'overdue' | 'waiting';
  title: string;
  description: string;
  items: DealPilotApplication[];
  emptyText: string;
  onOpen: (item: DealPilotApplication) => void;
  onSnooze: (item: DealPilotApplication) => void;
  onComplete: (item: DealPilotApplication) => void;
  savingId: string;
}) {
  const icon = kind === 'overdue'
    ? <CircleAlert size={16} />
    : kind === 'today' ? <CalendarDays size={16} /> : <MessageCircle size={16} />;
  return <section className={`applications-reminder-queue queue-${kind}`} aria-label={title} data-testid={`reminder-queue-${kind}`}>
    <header className="reminder-queue-head">
      <span className="reminder-queue-icon">{icon}</span>
      <div><h2>{title}</h2><p>{description}</p></div>
      <b>{items.length}</b>
    </header>
    {items.length === 0
      ? <p className="reminder-queue-empty">{emptyText}</p>
      : <div className="reminder-queue-list">
        {items.map((item) => {
          const reminder = getApplicationReminder(item, localToday());
          const age = reminder.daysWithoutResponse;
          return <article className="reminder-queue-item" key={item.id} data-testid={`reminder-item-${kind}-${item.id}`}>
            <div className="reminder-queue-copy">
              <strong title={item.title}>{item.title}</strong>
              <span>{item.organization || item.category} · {item.status}</span>
              <small>{getApplicationDeadline(item)
                ? `Срок подачи · ${formatDate(getApplicationDeadline(item)!)}`
                : 'Срок не указан'}</small>
              {(item.nextActionText || item.nextActionDate) && <small>
                Следующее действие · {item.nextActionText || 'Действие'}{item.nextActionDate ? ` · ${formatDate(item.nextActionDate)}` : ' · дата не указана'}
              </small>}
              {kind === 'waiting' && <small>{age === null
                ? 'Дата последнего контакта не указана'
                : `Без ответа · ${age} ${age === 1 ? 'день' : 'дн.'}`}</small>}
              {kind !== 'waiting' && reminder.dueType === 'response' && <small>{age === null
                ? 'Дата последнего контакта не указана'
                : `Без ответа · ${age} дн.`}</small>}
            </div>
            <div className="reminder-queue-actions">
              <button type="button" className="app-button app-button-quiet" onClick={() => onOpen(item)} data-testid={`button-open-reminder-${item.id}`}>Открыть</button>
              <button type="button" className="app-button app-button-snooze" onClick={() => onSnooze(item)} disabled={savingId === item.id} data-testid={`button-snooze-reminder-${item.id}`}><Clock3 size={13} />{savingId === item.id ? 'Сохраняем…' : 'Напомнить позже'}</button>
              <button type="button" className="app-button app-button-complete" onClick={() => onComplete(item)} disabled={savingId === item.id} data-testid={`button-complete-reminder-${item.id}`}><Check size={13} />Отметить выполненным</button>
            </div>
          </article>;
        })}
      </div>}
  </section>;
}

function ApplicationCard({ item, onEdit, onDelete, onRepeatContact, deleting, savingContact }: {
  item: DealPilotApplication;
  onEdit: () => void;
  onDelete: () => void;
  onRepeatContact: () => void;
  deleting: boolean;
  savingContact: boolean;
}) {
  const reminder = getApplicationReminder(item, localToday());
  const tracksResponse = ['Отправлено', 'Ожидаю ответа'].includes(item.status);
  return <article className="application-card" data-testid={`application-card-${item.id}`}>
    <div className="application-card-main">
      <div className="application-card-top">
        <span className="application-category">{item.category}</span>
        <span className={`application-status status-${statusClass(item.status)}`} data-testid={`application-status-${item.id}`}><i />{item.status}</span>
        {reminder.level !== 'none' && <span className={`application-reminder-pill ${reminder.level === 'overdue' ? 'is-overdue' : ''}`}><Bell size={12} />{reminder.label}</span>}
      </div>
      <h3>{item.title}</h3>
      {item.organization && <p className="application-organization">{item.organization}</p>}
      {item.comment && <p className="application-comment">{item.comment}</p>}
      <div className="application-meta">
        <span><Clock3 size={13} />Добавлено {formatDate(item.addedAt)}</span>
        {item.lastContactDate && <span><MessageCircle size={13} />Последний контакт · {formatDate(item.lastContactDate)}</span>}
        {tracksResponse && <span className="application-response-age"><Clock3 size={13} />{reminder.daysWithoutResponse === null ? 'Дата контакта не указана' : `Без ответа · ${reminder.daysWithoutResponse} дн.`}</span>}
        <span className={`application-next-action ${reminder.dueType === 'deadline' && reminder.level === 'overdue' ? 'is-overdue' : ''}`}><CalendarDays size={13} />Срок подачи · {getApplicationDeadline(item) ? formatDate(getApplicationDeadline(item)!) : 'Срок не указан'}</span>
        <span className={`application-next-action ${reminder.dueType === 'action' && reminder.level === 'overdue' ? 'is-overdue' : ''}`}><Check size={13} />Следующее действие · {item.nextActionText || 'Не запланировано'}{item.nextActionDate ? ` · ${formatDate(item.nextActionDate)}` : ''}</span>
        {item.link && <a href={item.link} target="_blank" rel="noreferrer" className="application-link" aria-label={`Открыть ссылку: ${item.title}`} data-testid={`link-application-${item.id}`}><ExternalLink size={13} />Открыть</a>}
        {item.linkedProcurementSource && item.linkedProcurementId && <Link href={procurementApplicationHref(item.linkedProcurementSource, item.linkedProcurementId)} className="application-link" data-testid={`link-origin-procurement-mobile-${item.id}`}><ArrowUpRight size={13} />Исходная закупка</Link>}
      </div>
    </div>
    <div className="application-card-actions">
      {tracksResponse && <button type="button" className="app-button app-button-quiet application-repeat-contact" onClick={onRepeatContact} disabled={savingContact} data-testid={`button-repeat-contact-${item.id}`}><MessageCircle size={14} />{savingContact ? 'Сохраняем…' : 'Написала повторно'}</button>}
      <button type="button" className="app-icon-button" onClick={onEdit} aria-label={`Редактировать: ${item.title}`} data-testid={`button-edit-application-${item.id}`}><Pencil size={15} /></button>
      <button type="button" className="app-icon-button app-icon-delete" onClick={onDelete} disabled={deleting} aria-label={`Удалить: ${item.title}`} data-testid={`button-delete-application-${item.id}`}><Trash2 size={15} /></button>
    </div>
  </article>;
}

export default function MyApplicationsPage() {
  const queryClient = useQueryClient();
  const applicationsQuery = useGetDealPilotApplications();
  const createApplication = useCreateDealPilotApplication();
  const updateApplication = useUpdateDealPilotApplication();
  const deleteApplication = useDeleteDealPilotApplication();
  const queryString = useSearch();
  const openedFromTask = useRef('');
  const openedFromProcurement = useRef(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reminderFilter, setReminderFilter] = useState<'today' | 'overdue' | 'next-7-days' | 'no-response' | 'all'>('all');
  const [activeTab, setActiveTab] = useState<'list' | 'analytics'>('list');
  const [analyticsPeriod, setAnalyticsPeriod] = useState<ApplicationAnalyticsPeriod>('all');
  const [formRecord, setFormRecord] = useState<DealPilotApplication | null | undefined>(undefined);
  const [formPrefill, setFormPrefill] = useState<DealPilotApplicationInput | null>(null);
  const [feedback, setFeedback] = useState('');
  const [mutationError, setMutationError] = useState('');
  const [savingReminderId, setSavingReminderId] = useState('');
  const applications = applicationsQuery.data?.applications ?? [];
  const today = localToday();
  const counts = countApplications(applications);
  const analytics = useMemo(
    () => calculateApplicationAnalytics(applications, analyticsPeriod, today),
    [applications, analyticsPeriod, today],
  );
  const reminderGroups = getApplicationReminderGroups(applications, today);
  const attentionItems = getApplicationsRequiringAttention(applications, today);
  const filtered = useMemo(() => filterApplications(applications, {
    search,
    category: categoryFilter,
    status: statusFilter,
    reminder: reminderFilter,
  }, today), [applications, categoryFilter, reminderFilter, search, statusFilter, today]);
  const pending = createApplication.isPending || updateApplication.isPending;
  const invalidate = () => queryClient.invalidateQueries({ queryKey: getGetDealPilotApplicationsQueryKey() });
  const resetFeedback = () => { setFeedback(''); setMutationError(''); };
  useEffect(() => {
    const requestedId = new URLSearchParams(queryString).get('open');
    if (!requestedId || openedFromTask.current === requestedId || applicationsQuery.isLoading) return;
    const record = applications.find((item) => item.id === requestedId);
    if (record) {
      openedFromTask.current = requestedId;
      setFormRecord(record);
    }
  }, [applications, applicationsQuery.isLoading, queryString]);
  useEffect(() => {
    if (openedFromProcurement.current) return;
    const params = new URLSearchParams(queryString);
    if (params.get('fromProcurement') !== '1') return;
    openedFromProcurement.current = true;
    try {
      const raw = window.sessionStorage.getItem(PROCUREMENT_APPLICATION_DRAFT_KEY);
      window.sessionStorage.removeItem(PROCUREMENT_APPLICATION_DRAFT_KEY);
      if (raw) {
        const prefill = JSON.parse(raw) as DealPilotApplicationInput;
        if (prefill.title && prefill.category === 'Закупка') {
          resetFeedback();
          setFormRecord(null);
          setFormPrefill(prefill);
        } else {
          setMutationError('Не удалось открыть данные закупки. Создайте заявку вручную.');
        }
      } else {
        setMutationError('Данные закупки устарели. Создайте заявку вручную.');
      }
    } catch {
      setMutationError('Не удалось прочитать данные закупки. Создайте заявку вручную.');
    }
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [queryString]);
  const repeatContact = (item: DealPilotApplication) => {
    resetFeedback();
    const data = applicationInput({
      ...item,
      lastContactDate: today,
      reminderSnoozedUntil: null,
      reminderCompletedDate: null,
    }) as DealPilotApplicationInput;
    updateApplication.mutate({ id: item.id, data }, {
      onSuccess: () => { void invalidate(); setFeedback('Дата последнего контакта обновлена.'); },
      onError: (error) => setMutationError(errorMessage(error)),
    });
  };
  const updateReminder = (
    item: DealPilotApplication,
    changes: Partial<Pick<DealPilotApplicationInput, 'nextActionText' | 'nextActionDate' | 'reminderSnoozedUntil' | 'reminderCompletedDate'>>,
    successMessage: string,
  ) => {
    resetFeedback();
    setSavingReminderId(item.id);
    const data = applicationInput({ ...item, ...changes }) as DealPilotApplicationInput;
    updateApplication.mutate({ id: item.id, data }, {
      onSuccess: () => {
        void invalidate();
        setFeedback(successMessage);
        setSavingReminderId('');
      },
      onError: (error) => {
        setMutationError(errorMessage(error));
        setSavingReminderId('');
      },
    });
  };
  const snoozeReminder = (item: DealPilotApplication) => {
    const tomorrow = addCalendarDays(today, 1);
    updateReminder(item, {
      nextActionDate: tomorrow,
      reminderSnoozedUntil: tomorrow,
      reminderCompletedDate: null,
    }, 'Напоминание перенесено на завтра.');
  };
  const completeReminder = (item: DealPilotApplication) => updateReminder(item, {
    nextActionText: '',
    nextActionDate: null,
    reminderSnoozedUntil: null,
    reminderCompletedDate: today,
  }, 'Напоминание отмечено выполненным.');
  const save = (data: DealPilotApplicationInput) => {
    resetFeedback();
    if (formRecord) {
      updateApplication.mutate({ id: formRecord.id, data }, {
        onSuccess: () => { void invalidate(); setFormRecord(undefined); setFormPrefill(null); setFeedback('Изменения сохранены.'); },
        onError: (error) => setMutationError(errorMessage(error)),
      });
    } else {
      createApplication.mutate({ data }, {
        onSuccess: () => { void invalidate(); setFormRecord(undefined); setFormPrefill(null); setFeedback('Запись добавлена.'); },
        onError: (error) => setMutationError(errorMessage(error)),
      });
    }
  };
  const remove = (item: DealPilotApplication) => {
    if (!window.confirm(`Удалить запись «${item.title}»? Это действие нельзя отменить.`)) return;
    resetFeedback();
    deleteApplication.mutate({ id: item.id }, {
      onSuccess: () => { void invalidate(); setFeedback('Запись удалена.'); },
      onError: (error) => setMutationError(errorMessage(error)),
    });
  };
  const hasFilters = Boolean(search || categoryFilter || statusFilter || reminderFilter !== 'all');
  const clearFilters = () => { setSearch(''); setCategoryFilter(''); setStatusFilter(''); setReminderFilter('all'); };

  if (applicationsQuery.isLoading) return <div className="my-applications-page page-enter">
    <div className="applications-loading" role="status" aria-label="Загружаем записи">
      <div className="applications-loading-head"><span /><span /><span /></div>
      <div className="applications-skeleton" /><div className="applications-skeleton" /><div className="applications-skeleton" />
    </div>
  </div>;
  if (applicationsQuery.isError) return <div className="my-applications-page page-enter">
    <section className="applications-error" role="alert"><div className="applications-state-icon"><CircleAlert size={20} /></div>
      <h1>Не удалось загрузить записи</h1><p>Проверьте соединение и повторите попытку.</p>
      <button className="app-button app-button-primary" onClick={() => void applicationsQuery.refetch()} data-testid="button-retry-applications">Повторить загрузку</button>
    </section>
  </div>;

  return <div className="my-applications-page page-enter">
    <header className="applications-heading">
      <div>
        <div className="overline"><span className="overline-mark" /> ЛИЧНЫЙ ТРЕКЕР ВОЗМОЖНОСТЕЙ</div>
        <h1 className="page-title font-display">Мои заявки<span className="title-period">.</span></h1>
        <p className="page-subtitle">Соберите важные возможности в одном месте — и не теряйте следующий шаг.</p>
      </div>
      <button type="button" className="app-button app-button-primary applications-add" onClick={() => { resetFeedback(); setFormPrefill(null); setFormRecord(null); }} data-testid="button-add-application"><Plus size={17} />Новая заявка</button>
    </header>

    <div className="applications-view-tabs" role="group" aria-label="Разделы заявок">
      <button type="button" aria-pressed={activeTab === 'list'} className={`app-button ${activeTab === 'list' ? 'app-button-primary' : 'app-button-quiet'}`} onClick={() => setActiveTab('list')} data-testid="tab-applications-list">Мои заявки</button>
      <button type="button" aria-pressed={activeTab === 'analytics'} className={`app-button ${activeTab === 'analytics' ? 'app-button-primary' : 'app-button-quiet'}`} onClick={() => setActiveTab('analytics')} data-testid="tab-applications-analytics">Аналитика заявок</button>
    </div>

    {activeTab === 'analytics'
      ? <ApplicationAnalyticsTab analytics={analytics} period={analyticsPeriod} onPeriodChange={setAnalyticsPeriod} />
      : <>
    <section className="applications-reminder-board" aria-label="Напоминания" data-testid="applications-attention">
      <div className="applications-reminder-board-heading">
        <div><span className="overline"><span className="overline-mark" /> КОНТРОЛЬ СЛЕДУЮЩИХ ШАГОВ</span><h2>Напоминания</h2></div>
        <span>{attentionItems.length + reminderGroups.waiting.length} заявок в очереди</span>
      </div>
      <div className="applications-reminder-grid">
        <ReminderQueueSection kind="today" title="Ответить сегодня" description="Срок или действие наступили" items={reminderGroups.today} emptyText="Сегодня нет запланированных действий." onOpen={(item) => { resetFeedback(); setFormRecord(item); }} onSnooze={snoozeReminder} onComplete={completeReminder} savingId={savingReminderId} />
        <ReminderQueueSection kind="overdue" title="Просрочено" description="Срок подачи или действие прошли" items={reminderGroups.overdue} emptyText="Просроченных заявок нет." onOpen={(item) => { resetFeedback(); setFormRecord(item); }} onSnooze={snoozeReminder} onComplete={completeReminder} savingId={savingReminderId} />
        <ReminderQueueSection kind="waiting" title="Ожидаю ответа" description="Нет отмеченного ответа" items={reminderGroups.waiting} emptyText="Нет заявок, ожидающих ответа." onOpen={(item) => { resetFeedback(); setFormRecord(item); }} onSnooze={snoozeReminder} onComplete={completeReminder} savingId={savingReminderId} />
      </div>
    </section>

    <section className="applications-summary" aria-label="Сводка по заявкам">
      <div className="applications-summary-intro"><span className="summary-mark"><FilePlus2 size={17} /></span><div><strong>Ваш список</strong><small>Личное рабочее пространство</small></div></div>
      <div className="applications-kpi"><strong>{counts.total}</strong><span>Всего заявок</span></div>
      <div className="applications-kpi"><strong>{counts.inProgress}</strong><span>В работе</span></div>
      <div className="applications-kpi applications-kpi-success"><strong>{counts.successful}</strong><span>Успешные</span></div>
      <div className="applications-summary-note"><span className="summary-live-dot" />Данные сохраняются в рабочем пространстве</div>
    </section>

    <section className="applications-panel">
      <div className="applications-panel-heading">
        <div><div className="panel-title-line"><h2>Возможности и заявки</h2><span className="count-chip">{filtered.length}</span></div>
          <p>{hasFilters ? `Найдено записей: ${filtered.length}` : 'Следующие шаги остаются на виду'}</p>
        </div>
        <div className="applications-sort-note"><ArrowUpRight size={14} />БЛИЖАЙШИЕ ШАГИ СВЕРХУ</div>
      </div>
      <div className="applications-filters">
        <label className="applications-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск по названию, компании, заметке…" aria-label="Поиск записей" data-testid="input-search-applications" />{search && <button type="button" onClick={() => setSearch('')} aria-label="Очистить поиск"><X size={14} /></button>}</label>
        <label className="applications-filter-select"><span className="sr-only">Фильтр по типу</span><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} data-testid="filter-application-category"><option value="">Все типы</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label>
        <label className="applications-filter-select"><span className="sr-only">Фильтр по статусу</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} data-testid="filter-application-status"><option value="">Все статусы</option>{statuses.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label>
        <div className="applications-quick-filters" role="group" aria-label="Быстрые фильтры по срокам">
          <button type="button" aria-pressed={reminderFilter === 'overdue'} className={`application-quick-filter ${reminderFilter === 'overdue' ? 'is-active is-overdue' : ''}`} onClick={() => setReminderFilter(reminderFilter === 'overdue' ? 'all' : 'overdue')} data-testid="filter-applications-overdue">Просрочено</button>
          <button type="button" aria-pressed={reminderFilter === 'today'} className={`application-quick-filter ${reminderFilter === 'today' ? 'is-active' : ''}`} onClick={() => setReminderFilter(reminderFilter === 'today' ? 'all' : 'today')} data-testid="filter-applications-today">Сегодня</button>
          <button type="button" aria-pressed={reminderFilter === 'next-7-days'} className={`application-quick-filter ${reminderFilter === 'next-7-days' ? 'is-active' : ''}`} onClick={() => setReminderFilter(reminderFilter === 'next-7-days' ? 'all' : 'next-7-days')} data-testid="filter-applications-next-7-days">Ближайшие 7 дней</button>
        </div>
        <label className="applications-filter-select applications-reminder-filter"><span className="sr-only">Дополнительный фильтр напоминаний</span><select value={reminderFilter === 'no-response' ? 'no-response' : 'all'} onChange={(event) => setReminderFilter(event.target.value as typeof reminderFilter)} data-testid="filter-application-reminder"><option value="all">Все сроки</option><option value="no-response">Без ответа</option></select><ChevronDown size={14} /></label>
        {hasFilters && <button type="button" className="applications-clear" onClick={clearFilters} data-testid="button-clear-application-filters"><FilterX size={14} />Сбросить</button>}
      </div>
      {(feedback || mutationError) && <div className={`applications-feedback ${mutationError ? 'feedback-error' : ''}`} role={mutationError ? 'alert' : 'status'} data-testid="application-mutation-feedback">
        {mutationError ? <CircleAlert size={15} /> : <Check size={15} />}{mutationError || feedback}
        {mutationError && <button type="button" onClick={resetFeedback} aria-label="Скрыть сообщение"><X size={14} /></button>}
      </div>}
      {deleteApplication.isPending && <div className="applications-saving" role="status">Удаляем запись…</div>}

      {applications.length === 0
        ? <div className="applications-empty" data-testid="applications-empty">
          <div className="applications-state-icon"><FilePlus2 size={21} /></div>
          <span className="applications-empty-kicker">НАЧНИТЕ С ОДНОЙ ЗАПИСИ</span>
          <h3>Пока здесь тихо</h3>
          <p>Добавьте вакансию, проект или событие — и сохраните дату следующего шага, чтобы вернуться вовремя.</p>
          <button type="button" className="app-button app-button-primary" onClick={() => { resetFeedback(); setFormPrefill(null); setFormRecord(null); }} data-testid="button-add-first-application"><Plus size={16} />Новая заявка</button>
        </div>
        : filtered.length === 0
          ? <div className="applications-empty applications-filter-empty" data-testid="applications-filter-empty">
            <div className="applications-state-icon"><Search size={20} /></div><h3>Ничего не нашлось</h3>
            <p>Измените запрос или сбросьте фильтры, чтобы увидеть все записи.</p>
            <button type="button" className="app-button app-button-quiet" onClick={clearFilters} data-testid="button-reset-application-search">Сбросить фильтры</button>
          </div>
          : <>
            <div className="applications-table-wrap" data-testid="applications-list">
              <table className="applications-table">
                <thead><tr>
                  <th scope="col">Название</th><th scope="col">Категория</th><th scope="col">Организация / клиент</th>
                  <th scope="col">Ссылка</th><th scope="col">Дата добавления</th><th scope="col">Статус</th>
                  <th scope="col">Последний контакт / без ответа</th><th scope="col">Срок подачи</th><th scope="col">Следующее действие</th><th scope="col">Комментарий</th><th scope="col"><span className="sr-only">Действия</span></th>
                </tr></thead>
                <tbody>{filtered.map((item) => <tr key={item.id} data-testid={`application-row-${item.id}`}>
                  <td className="application-table-title">{item.title}{item.linkedProcurementSource && item.linkedProcurementId && <Link className="application-origin-link" href={procurementApplicationHref(item.linkedProcurementSource, item.linkedProcurementId)} data-testid={`link-origin-procurement-${item.id}`}>Исходная закупка <ArrowUpRight size={12} /></Link>}</td>
                  <td>{item.category}</td>
                  <td>{item.organization || '—'}</td>
                  <td>{item.link ? <a href={item.link} target="_blank" rel="noreferrer" className="application-link" aria-label={`Открыть ссылку: ${item.title}`}><ExternalLink size={13} />Открыть</a> : '—'}</td>
                  <td>{formatDate(item.addedAt)}</td>
                  <td><span className={`application-status status-${statusClass(item.status)}`}><i />{item.status}</span>{getApplicationReminder(item, today).level !== 'none' && <span className={`application-table-reminder ${getApplicationReminder(item, today).level === 'overdue' ? 'is-overdue' : ''}`}>{getApplicationReminder(item, today).label}</span>}</td>
                  <td>{item.lastContactDate ? formatDate(item.lastContactDate) : ['Отправлено', 'Ожидаю ответа'].includes(item.status) ? 'Дата не указана' : '—'}{getApplicationReminder(item, today).daysWithoutResponse !== null && <span className="application-table-response-age">Без ответа · {getApplicationReminder(item, today).daysWithoutResponse} дн.</span>}</td>
                  <td className={!getApplicationDeadline(item) ? 'application-no-date' : ''}>{getApplicationDeadline(item) ? formatDate(getApplicationDeadline(item)!) : 'Срок не указан'}{getApplicationDeadline(item) && getApplicationReminder(item, today).dueType === 'deadline' && getApplicationReminder(item, today).level !== 'none' && <span className={`application-table-reminder ${getApplicationReminder(item, today).level === 'overdue' ? 'is-overdue' : ''}`}>{getApplicationReminder(item, today).label}</span>}</td>
                  <td className="application-table-action">
                    <strong>{item.nextActionText || 'Не запланировано'}</strong>
                    <span className={!item.nextActionDate ? 'application-no-date' : ''}>{item.nextActionDate ? formatDate(item.nextActionDate) : 'Дата не указана'}</span>
                  </td>
                  <td className="application-table-comment">{item.comment || '—'}</td>
                  <td><div className="application-card-actions">
                    {['Отправлено', 'Ожидаю ответа'].includes(item.status) && <button type="button" className="app-button app-button-quiet application-repeat-contact" onClick={() => repeatContact(item)} disabled={updateApplication.isPending} data-testid={`button-repeat-contact-${item.id}`}><MessageCircle size={14} />Написала повторно</button>}
                    <button type="button" className="app-icon-button" onClick={() => { resetFeedback(); setFormRecord(item); }} aria-label={`Редактировать: ${item.title}`} data-testid={`button-edit-application-${item.id}`}><Pencil size={15} /></button>
                    <button type="button" className="app-icon-button app-icon-delete" onClick={() => remove(item)} disabled={deleteApplication.isPending} aria-label={`Удалить: ${item.title}`} data-testid={`button-delete-application-${item.id}`}><Trash2 size={15} /></button>
                  </div></td>
                </tr>)}</tbody>
              </table>
            </div>
            <div className="applications-mobile-list" data-testid="applications-mobile-list">
              {filtered.map((item) => <ApplicationCard key={item.id} item={item} deleting={deleteApplication.isPending} savingContact={updateApplication.isPending} onEdit={() => { resetFeedback(); setFormRecord(item); }} onDelete={() => remove(item)} onRepeatContact={() => repeatContact(item)} />)}
            </div>
          </>}
      <footer className="applications-panel-foot"><span>{filtered.length} {filtered.length === 1 ? 'запись' : filtered.length >= 2 && filtered.length <= 4 ? 'записи' : 'записей'}</span><span><i />Обновляется автоматически после изменений</span></footer>
    </section>
    </>}

    {formRecord !== undefined && <ApplicationForm
      key={formRecord?.id ?? formPrefill?.linkedProcurementId ?? 'new'}
      initial={formPrefill ?? formRecord ?? blankForm()}
      editing={Boolean(formRecord)}
      pending={pending}
      saveError={mutationError}
      onClose={() => { if (!pending) { setFormRecord(undefined); setFormPrefill(null); } }}
      onSubmit={save}
    />}
  </div>;
}
