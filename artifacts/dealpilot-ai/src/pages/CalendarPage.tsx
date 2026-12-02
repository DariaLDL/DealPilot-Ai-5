import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  CircleAlert, Clock3, ExternalLink, ListTodo, Pencil, Plus, RotateCcw, Trash2, X,
} from 'lucide-react';
import {
  getGetDealPilotCalendarQueryKey,
  useCreateDealPilotCalendarTask,
  useDeleteDealPilotCalendarTask,
  useGetDealPilotCalendar,
  useUpdateDealPilotCalendarTask,
  type DealPilotCalendarEvent,
  type DealPilotCalendarTaskInput,
} from '@workspace/api-client-react';
import {
  calendarEventTypeLabel, dateFromKey, dateOnly, getCalendarEventStatus,
  getWeekEvents, isEditableCalendarTask, localDateKey, monthGridDays, shiftMonth, weekDateKeys,
} from '../lib/calendar';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import './calendar.css';

const taskSchema = z.object({
  title: z.string().trim().min(1, 'Укажите название задачи').max(300, 'Не более 300 символов'),
  description: z.string().max(4000, 'Не более 4000 символов'),
  dueDate: z.string().min(1, 'Выберите дату'),
  taskType: z.enum(['personal', 'client_order']),
  clientName: z.string().max(300, 'Не более 300 символов'),
  status: z.enum(['Запланировано', 'В работе', 'Выполнено']),
}).superRefine((value, ctx) => {
  if (value.taskType === 'client_order' && !value.clientName.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['clientName'], message: 'Укажите заказчика' });
  }
});
type TaskFormValues = z.infer<typeof taskSchema>;
const emptyTask: TaskFormValues = {
  title: '', description: '', dueDate: '', taskType: 'personal', clientName: '', status: 'Запланировано',
};
const statuses: DealPilotCalendarTaskInput['status'][] = ['Запланировано', 'В работе', 'Выполнено'];
const monthName = (date: Date) => new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(date);
const dayLabel = (key: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat('ru-RU', options).format(dateFromKey(key));
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Не удалось выполнить действие. Проверьте соединение и повторите попытку.';
const typeClass = (event: DealPilotCalendarEvent) => `type-${event.eventType}`;

function TaskEditor({ event, date, pending, error, onClose, onSave, onDelete }: {
  event: DealPilotCalendarEvent | null; date: string; pending: boolean; error: string;
  onClose: () => void; onSave: (data: DealPilotCalendarTaskInput) => void; onDelete: () => void;
}) {
  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: event ? {
      title: event.title, description: event.description, dueDate: dateOnly(event.dueDate),
      taskType: event.eventType === 'client_order' ? 'client_order' : 'personal',
      clientName: event.clientName, status: event.taskStatus ?? 'Запланировано',
    } : { ...emptyTask, dueDate: date },
  });
  const taskType = form.watch('taskType');
  return <div className="calendar-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !pending) onClose(); }}>
    <section className="calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-editor-title" data-testid="calendar-task-editor">
      <header className="calendar-dialog-head">
        <div><span className="calendar-kicker">{event ? 'РАБОЧАЯ ЗАПИСЬ' : 'СВОЙ ПЛАН'}</span><h2 id="calendar-editor-title">{event ? 'Изменить задачу' : 'Новая задача'}</h2></div>
        <button type="button" className="calendar-icon-button" onClick={onClose} disabled={pending} aria-label="Закрыть форму" data-testid="button-close-calendar-editor"><X size={18} /></button>
      </header>
      <Form {...form}>
        <form className="calendar-form" onSubmit={form.handleSubmit((values) => onSave({ ...values, title: values.title.trim(), description: values.description.trim(), clientName: values.clientName.trim() }))}>
          <FormField control={form.control} name="title" render={({ field }) => <FormItem className="calendar-field full">
            <FormLabel>Название <i>*</i></FormLabel><FormControl><input {...field} autoFocus maxLength={300} placeholder="Например, подготовить документы" data-testid="input-calendar-title" /></FormControl><FormMessage />
          </FormItem>} />
          <FormField control={form.control} name="taskType" render={({ field }) => <FormItem className="calendar-field">
            <FormLabel>Тип записи</FormLabel><div className="calendar-select"><FormControl><select {...field} data-testid="select-calendar-type"><option value="personal">Личная задача</option><option value="client_order">Срок заказа клиента</option></select></FormControl><ChevronDown size={14} /></div><FormMessage />
          </FormItem>} />
          <FormField control={form.control} name="dueDate" render={({ field }) => <FormItem className="calendar-field">
            <FormLabel>Срок <i>*</i></FormLabel><FormControl><input type="date" {...field} data-testid="input-calendar-date" /></FormControl><FormMessage />
          </FormItem>} />
          {taskType === 'client_order' && <FormField control={form.control} name="clientName" render={({ field }) => <FormItem className="calendar-field full">
            <FormLabel>Клиент / заказчик <i>*</i></FormLabel><FormControl><input {...field} maxLength={300} placeholder="Название клиента" data-testid="input-calendar-client" /></FormControl><FormMessage />
          </FormItem>} />}
          <FormField control={form.control} name="status" render={({ field }) => <FormItem className="calendar-field full">
            <FormLabel>Статус</FormLabel><div className="calendar-select"><FormControl><select {...field} data-testid="select-calendar-task-status">{statuses.map((status) => <option key={status}>{status}</option>)}</select></FormControl><ChevronDown size={14} /></div><FormMessage />
          </FormItem>} />
          <FormField control={form.control} name="description" render={({ field }) => <FormItem className="calendar-field full">
            <FormLabel>Заметка</FormLabel><FormControl><textarea {...field} rows={3} maxLength={4000} placeholder="Что нужно учесть или подготовить" data-testid="input-calendar-description" /></FormControl><FormMessage />
          </FormItem>} />
          {error && <p className="calendar-form-error" role="alert" data-testid="calendar-save-error"><CircleAlert size={15} />{error}</p>}
          <footer className="calendar-form-actions">
            {event && <button type="button" className="calendar-button calendar-delete" onClick={onDelete} disabled={pending} data-testid="button-delete-calendar-task"><Trash2 size={15} />Удалить</button>}
            <button type="button" className="calendar-button calendar-secondary" onClick={onClose} disabled={pending} data-testid="button-cancel-calendar-task">Отмена</button>
            <button type="submit" className="calendar-button calendar-primary" disabled={pending} data-testid="button-save-calendar-task">{pending ? 'Сохраняем…' : <><Check size={15} />Сохранить</>}</button>
          </footer>
        </form>
      </Form>
    </section>
  </div>;
}

export default function CalendarPage() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const query = useGetDealPilotCalendar();
  const createTask = useCreateDealPilotCalendarTask();
  const updateTask = useUpdateDealPilotCalendarTask();
  const deleteTask = useDeleteDealPilotCalendarTask();
  const today = localDateKey(new Date());
  const [selectedDate, setSelectedDate] = useState(today);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [editorEvent, setEditorEvent] = useState<DealPilotCalendarEvent | null | undefined>(undefined);
  const [saveError, setSaveError] = useState('');
  const events = query.data?.events ?? [];
  const gridDays = useMemo(() => monthGridDays(visibleMonth.year, visibleMonth.month), [visibleMonth]);
  const weekEvents = useMemo(() => getWeekEvents(events, selectedDate, today), [events, selectedDate, today]);
  const weekKeys = useMemo(() => weekDateKeys(selectedDate), [selectedDate]);
  const weekDays = useMemo(() => {
    const selected = dateFromKey(selectedDate);
    const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'long' }).format(selected);
    return weekday;
  }, [selectedDate]);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: getGetDealPilotCalendarQueryKey() });
  const pending = createTask.isPending || updateTask.isPending || deleteTask.isPending;
  const shift = (delta: number) => setVisibleMonth((month) => shiftMonth(month.year, month.month, delta));
  const openEditor = (event?: DealPilotCalendarEvent) => { setSaveError(''); setEditorEvent(event ?? null); };
  const save = (data: DealPilotCalendarTaskInput) => {
    setSaveError('');
    const options = { onSuccess: () => { void invalidate(); setEditorEvent(undefined); }, onError: (error: unknown) => setSaveError(errorText(error)) };
    if (editorEvent) updateTask.mutate({ taskId: editorEvent.sourceId, data }, options);
    else createTask.mutate({ data }, options);
  };
  const removeTask = () => {
    if (!editorEvent) return;
    if (!window.confirm(`Удалить запись «${editorEvent.title}»? Это действие нельзя отменить.`)) return;
    deleteTask.mutate({ taskId: editorEvent.sourceId }, {
      onSuccess: () => { void invalidate(); setEditorEvent(undefined); },
      onError: (error) => setSaveError(errorText(error)),
    });
  };
  const changeStatus = (event: DealPilotCalendarEvent, status: DealPilotCalendarTaskInput['status']) => {
    updateTask.mutate({
      taskId: event.sourceId,
      data: {
        title: event.title, description: event.description, dueDate: dateOnly(event.dueDate),
        taskType: event.eventType === 'client_order' ? 'client_order' : 'personal',
        clientName: event.clientName, status,
      },
    }, { onSuccess: () => void invalidate(), onError: (error) => setSaveError(errorText(error)) });
  };
  const openEvent = (event: DealPilotCalendarEvent) => {
    if (isEditableCalendarTask(event)) openEditor(event);
    else if (event.sourcePath) setLocation(event.sourcePath);
  };
  const counts = {
    procurement: events.filter((event) => event.eventType === 'procurement').length,
    contact: events.filter((event) => event.eventType === 'application_contact').length,
    own: events.filter((event) => isEditableCalendarTask(event)).length,
  };

  if (query.isLoading) return <div className="calendar-page page-enter" data-testid="calendar-loading">
    <header className="calendar-heading"><div><div className="overline"><span className="overline-mark" /> КОНТРОЛЬ СРОКОВ И СЛЕДУЮЩИХ ШАГОВ</div><h1 className="page-title font-display">Календарь<span className="title-period">.</span></h1><p className="page-subtitle">Закупки, контакты и ваши задачи — в одном рабочем ритме.</p></div></header>
    <div className="calendar-loading"><div className="calendar-skeleton calendar-skeleton-wide" /><div className="calendar-skeleton" /><div className="calendar-skeleton" /></div>
  </div>;
  if (query.isError) return <div className="calendar-page page-enter"><section className="calendar-state calendar-error" role="alert" data-testid="calendar-error">
    <span className="calendar-state-icon"><CircleAlert size={20} /></span><h1>Календарь не загрузился</h1><p>Не удалось получить события рабочего пространства. Проверьте соединение и попробуйте ещё раз.</p><button className="calendar-button calendar-primary" onClick={() => void query.refetch()} data-testid="button-retry-calendar"><RotateCcw size={15} />Повторить</button>
  </section></div>;

  return <div className="calendar-page page-enter" data-testid="calendar-content">
    <header className="calendar-heading">
      <div><div className="overline"><span className="overline-mark" /> КОНТРОЛЬ СРОКОВ И СЛЕДУЮЩИХ ШАГОВ</div><h1 className="page-title font-display">Календарь<span className="title-period">.</span></h1><p className="page-subtitle">Закупки, контакты и ваши задачи — в одном рабочем ритме.</p></div>
      <button type="button" className="calendar-button calendar-primary calendar-add" onClick={() => openEditor()} data-testid="button-add-calendar-task"><Plus size={16} />Добавить задачу</button>
    </header>
    <div className="calendar-source-note" data-testid="calendar-source-notice"><span><CalendarDays size={15} /></span><p>Сроки закупок берутся только из импортированных <strong>не тестовых</strong> записей. Тестовые закупки и тестовые импорты в календарь не попадают.</p></div>
    <div className="calendar-overview" data-testid="calendar-summary">
      <div><span className="calendar-overview-mark mark-deadline" /><strong>{counts.procurement}</strong><small>сроков закупок</small></div>
      <div><span className="calendar-overview-mark mark-contact" /><strong>{counts.contact}</strong><small>контактов по заявкам</small></div>
      <div><span className="calendar-overview-mark mark-own" /><strong>{counts.own}</strong><small>ваших задач и заказов</small></div>
      <div className="calendar-sync-note"><span />Данные рабочего пространства</div>
    </div>

    {saveError && !editorEvent && <div className="calendar-inline-error" role="alert" data-testid="calendar-mutation-error"><CircleAlert size={15} />{saveError}<button type="button" onClick={() => setSaveError('')} aria-label="Скрыть сообщение"><X size={14} /></button></div>}
    {pending && <div className="calendar-saving" role="status" data-testid="calendar-saving">Сохраняем изменения…</div>}

    <div className="calendar-layout">
      <section className="calendar-month-panel" aria-label="Календарь по месяцам">
        <div className="calendar-month-head">
          <div><span className="calendar-kicker">МЕСЯЦ</span><h2 data-testid="calendar-month-label">{monthName(new Date(visibleMonth.year, visibleMonth.month - 1, 1))}</h2></div>
          <div className="calendar-month-controls"><button type="button" onClick={() => shift(-1)} aria-label="Предыдущий месяц" data-testid="button-calendar-prev-month"><ChevronLeft size={17} /></button><button type="button" onClick={() => { const now = new Date(); setVisibleMonth({ year: now.getFullYear(), month: now.getMonth() + 1 }); setSelectedDate(today); }} data-testid="button-calendar-today">Сегодня</button><button type="button" onClick={() => shift(1)} aria-label="Следующий месяц" data-testid="button-calendar-next-month"><ChevronRight size={17} /></button></div>
        </div>
        <div className="calendar-grid" role="grid" aria-label={monthName(new Date(visibleMonth.year, visibleMonth.month - 1, 1))}>
          {['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'].map((label) => <div className="calendar-weekday" role="columnheader" key={label}>{label}</div>)}
          {gridDays.map((day) => {
            const dayEvents = events.filter((event) => dateOnly(event.dueDate) === day.date);
            const selected = day.date === selectedDate;
            return <button type="button" role="gridcell" aria-selected={selected} aria-label={`${dayLabel(day.date)}, событий: ${dayEvents.length}`} className={`calendar-day ${day.inMonth ? '' : 'outside-month'} ${selected ? 'is-selected' : ''} ${day.date === today ? 'is-today' : ''}`} key={day.date} onClick={() => setSelectedDate(day.date)} data-testid={`calendar-day-${day.date}`}>
              <span className="calendar-day-number">{Number(day.date.slice(-2))}</span>
              {dayEvents.length > 0 && <span className="calendar-day-dots" aria-label={`${dayEvents.length} событий`}>{dayEvents.slice(0, 3).map((event) => <i key={event.id} className={`dot-${event.eventType}`} />)}{dayEvents.length > 3 && <b>+{dayEvents.length - 3}</b>}</span>}
              <span className="calendar-day-count">{dayEvents.length > 0 ? dayEvents.length : ''}</span>
            </button>;
          })}
        </div>
        <div className="calendar-legend" aria-label="Типы событий">
          <span><i className="dot-procurement" />Закупка</span><span><i className="dot-application_contact" />Контакт</span><span><i className="dot-personal_task" />Личная задача</span><span><i className="dot-client_order" />Заказ клиента</span>
        </div>
      </section>
      <section className="calendar-week-panel" aria-label="События выбранной недели" data-testid="calendar-week-events">
        <header className="calendar-week-head">
          <div><span className="calendar-kicker">НЕДЕЛЯ · {weekEvents.length} {weekEvents.length === 1 ? 'СОБЫТИЕ' : 'СОБЫТИЙ'}</span><h2>{weekDays.charAt(0).toLocaleUpperCase('ru') + weekDays.slice(1)}<span> · {dayLabel(selectedDate)}</span></h2><p>{dayLabel(weekKeys[0]!, { day: 'numeric', month: 'short' })} — {dayLabel(weekKeys[6]!, { day: 'numeric', month: 'short' })}</p></div>
          <button type="button" className="calendar-week-add" onClick={() => openEditor()} aria-label="Добавить задачу на выбранную дату" data-testid="button-add-week-task"><Plus size={16} /></button>
        </header>
        {weekEvents.length === 0 ? <div className="calendar-week-empty" data-testid="calendar-week-empty"><span><ListTodo size={20} /></span><strong>На этой неделе записей нет</strong><p>Добавьте личную задачу или срок заказа клиента, чтобы не потерять следующий шаг.</p><button type="button" className="calendar-button calendar-secondary" onClick={() => openEditor()}>Создать задачу <Plus size={14} /></button></div>
          : <div className="calendar-event-list">{weekEvents.map((event) => {
            const status = getCalendarEventStatus(event, today);
            const editable = isEditableCalendarTask(event);
            return <article className={`calendar-event ${typeClass(event)} ${status === 'Просрочено' ? 'event-overdue' : ''}`} key={event.id} data-testid={`calendar-event-${event.id}`}>
              <div className="event-date"><strong>{Number(dateOnly(event.dueDate).slice(-2))}</strong><span>{new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(dateFromKey(dateOnly(event.dueDate))).replace('.', '')}</span></div>
              <div className="event-accent" />
              <div className="event-copy">
                <div className="event-meta"><span className="event-type-label">{calendarEventTypeLabel(event.eventType)}</span><span className={`event-status status-${status === 'Просрочено' ? 'overdue' : status === 'Выполнено' ? 'done' : status === 'В работе' ? 'working' : 'planned'}`} data-testid={`calendar-status-${event.id}`}><i />{status}</span></div>
                <button type="button" className="event-title" onClick={() => openEvent(event)} data-testid={`button-open-calendar-event-${event.id}`}>{event.title}</button>
                {(event.clientName || event.sourceLabel) && <p className="event-subtitle">{event.clientName || event.sourceLabel}</p>}
                {event.description && <p className="event-description">{event.description}</p>}
                {editable ? <div className="event-actions">
                  <label className="event-status-control"><span className="sr-only">Статус: {event.title}</span><select value={event.taskStatus ?? 'Запланировано'} onChange={(e) => changeStatus(event, e.target.value as DealPilotCalendarTaskInput['status'])} disabled={pending} data-testid={`select-calendar-status-${event.id}`}>{statuses.map((value) => <option key={value}>{value}</option>)}</select><ChevronDown size={12} /></label>
                  <button type="button" onClick={() => openEditor(event)} aria-label={`Изменить: ${event.title}`} data-testid={`button-edit-calendar-event-${event.id}`}><Pencil size={13} />Изменить</button>
                </div> : <button type="button" className="event-open-source" onClick={() => openEvent(event)} data-testid={`button-source-calendar-event-${event.id}`}>{event.sourceLabel || 'Открыть запись'}<ExternalLink size={12} /></button>}
              </div>
            </article>;
          })}</div>}
        <footer className="calendar-week-foot"><span><Clock3 size={13} />Статусы сроков рассчитываются по исходным записям</span><span>{weekEvents.length} в выбранной неделе</span></footer>
      </section>
    </div>
    {editorEvent !== undefined && <TaskEditor key={editorEvent?.id ?? 'new'} event={editorEvent} date={selectedDate} pending={pending} error={saveError} onClose={() => { if (!pending) setEditorEvent(undefined); }} onSave={save} onDelete={removeTask} />}
  </div>;
}
