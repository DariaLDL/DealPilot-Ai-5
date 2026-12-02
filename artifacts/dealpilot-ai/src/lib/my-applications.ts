import type { DealPilotApplicationChecklistItem, DealPilotApplicationInput } from '@workspace/api-client-react';

export interface ApplicationTrackerRecord {
  title: string;
  category: string;
  organization: string;
  link: string;
  status: string;
  sentDate?: string | null;
  lastContactDate?: string | null;
  deadlineDate?: string | null;
  nextActionText?: string;
  nextActionDate: string | null;
  reminderSnoozedUntil?: string | null;
  reminderCompletedDate?: string | null;
  orderAmount?: number | null;
  paidAmount?: number | null;
  procurementNumber?: string | null;
  procurementAmount?: number | null;
  procurementCurrency?: string | null;
  procurementDeadline?: string | null;
  linkedProcurementSource?: 'demo' | 'imported' | null;
  linkedProcurementId?: string | null;
  preparationChecklist?: DealPilotApplicationChecklistItem[];
  participationDecision?: 'Участвуем' | 'Нужно уточнить' | 'Пропускаем' | null;
  participationReason?: string;
  responseDate?: string | null;
  responseResult?: string | null;
  completionDate?: string | null;
  comment: string;
  addedAt: string;
}

export interface ApplicationTrackerFilters {
  search?: string;
  category?: string;
  status?: string;
  reminder?: 'today' | 'overdue' | 'next-7-days' | 'no-response' | 'all';
}

export type ApplicationReminderLevel = 'none' | 'remind' | 'overdue';
export interface ApplicationReminder {
  level: ApplicationReminderLevel;
  label: 'Нет напоминания' | 'Пора напомнить' | 'Просрочено';
  daysWithoutResponse: number | null;
  dueDate: string | null;
  dueType: 'deadline' | 'action' | 'response' | null;
}
export interface ApplicationReminderGroups<T extends ApplicationTrackerRecord> {
  today: T[];
  overdue: T[];
  waiting: T[];
}

const responseStatuses = new Set(['Отправлено', 'Ожидаю ответа']);
const terminalStatuses = new Set(['Успешно', 'Отказ']);
const millisecondsPerDay = 24 * 60 * 60 * 1000;

function dayOrdinal(value: string | null | undefined): number | null {
  if (!value) return null;
  const normalized = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
  const [year, month, day] = normalized.split('-').map(Number);
  const timestamp = Date.UTC(year, month - 1, day);
  const parsed = new Date(timestamp);
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return null;
  return Math.floor(timestamp / millisecondsPerDay);
}

function ordinalDate(ordinal: number): string {
  return new Date(ordinal * millisecondsPerDay).toISOString().slice(0, 10);
}

export function localToday(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function applicationInput(item: ApplicationTrackerRecord) {
  return {
    title: item.title,
    category: item.category,
    organization: item.organization,
    link: item.link,
    status: item.status,
    sentDate: calendarDateInputValue(item.sentDate ?? null),
    lastContactDate: calendarDateInputValue(item.lastContactDate ?? null),
    deadlineDate: calendarDateInputValue(item.deadlineDate ?? item.procurementDeadline ?? null),
    nextActionText: item.nextActionText ?? '',
    nextActionDate: calendarDateInputValue(item.nextActionDate),
    reminderSnoozedUntil: calendarDateInputValue(item.reminderSnoozedUntil ?? null),
    reminderCompletedDate: calendarDateInputValue(item.reminderCompletedDate ?? null),
    orderAmount: item.orderAmount ?? null,
    paidAmount: item.paidAmount ?? null,
    procurementNumber: item.procurementNumber ?? null,
    procurementAmount: item.procurementAmount ?? null,
    procurementCurrency: item.procurementCurrency ?? null,
    procurementDeadline: calendarDateInputValue(item.procurementDeadline ?? null),
    linkedProcurementSource: item.linkedProcurementSource ?? null,
    linkedProcurementId: item.linkedProcurementId ?? null,
    preparationChecklist: item.preparationChecklist ?? [],
    participationDecision: item.participationDecision ?? null,
    participationReason: item.participationReason ?? '',
    responseDate: calendarDateInputValue(item.responseDate ?? null),
    responseResult: item.responseResult ?? null,
    completionDate: calendarDateInputValue(item.completionDate ?? null),
    comment: item.comment,
  };
}

export function calendarDateInputValue(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

export function getApplicationDeadline(
  item: Pick<ApplicationTrackerRecord, 'category' | 'deadlineDate' | 'procurementDeadline'>,
): string | null {
  return calendarDateInputValue(item.deadlineDate ?? null)
    ?? (item.category === 'Закупка' ? calendarDateInputValue(item.procurementDeadline ?? null) : null);
}

export function addCalendarDays(value: string, days: number): string {
  const ordinal = dayOrdinal(value);
  return ordinal === null ? value : ordinalDate(ordinal + days);
}

function hasReceivedResponse(item: Pick<ApplicationTrackerRecord, 'status' | 'responseDate' | 'responseResult'>): boolean {
  return Boolean(item.responseDate || item.responseResult)
    || ['В работе', 'Успешно', 'Отказ'].includes(item.status);
}

function reminderCompletedForCurrentCycle(
  item: Pick<ApplicationTrackerRecord, 'lastContactDate' | 'nextActionDate' | 'reminderCompletedDate'>,
): boolean {
  const completedOrdinal = dayOrdinal(item.reminderCompletedDate);
  if (completedOrdinal === null) return false;
  const triggerOrdinals = [dayOrdinal(item.lastContactDate), dayOrdinal(item.nextActionDate)]
    .filter((value): value is number => value !== null);
  return triggerOrdinals.length === 0 || Math.max(...triggerOrdinals) <= completedOrdinal;
}

export function getApplicationReminder(
  item: Pick<ApplicationTrackerRecord,
    'status' | 'lastContactDate' | 'deadlineDate' | 'procurementDeadline' | 'category'
    | 'nextActionDate' | 'responseDate' | 'responseResult'
    | 'reminderSnoozedUntil' | 'reminderCompletedDate'>,
  today: string,
): ApplicationReminder {
  const todayOrdinal = dayOrdinal(today);
  const lastContactOrdinal = dayOrdinal(item.lastContactDate);
  const actionOrdinal = dayOrdinal(item.nextActionDate);
  const deadlineOrdinal = dayOrdinal(getApplicationDeadline(item));
  const isOpen = !terminalStatuses.has(item.status);
  const tracksResponse = responseStatuses.has(item.status) && !hasReceivedResponse(item);
  const daysWithoutResponse = tracksResponse && todayOrdinal !== null && lastContactOrdinal !== null
    ? Math.max(0, todayOrdinal - lastContactOrdinal)
    : null;
  const responseReminderOrdinal = tracksResponse && lastContactOrdinal !== null
    ? lastContactOrdinal + 3
    : null;
  const completedOrdinal = dayOrdinal(item.reminderCompletedDate);
  const snoozedUntilOrdinal = dayOrdinal(item.reminderSnoozedUntil);
  const snoozed = snoozedUntilOrdinal !== null && todayOrdinal !== null && snoozedUntilOrdinal > todayOrdinal;
  const actionIsActive = isOpen && actionOrdinal !== null
    && !(completedOrdinal !== null && completedOrdinal >= actionOrdinal) && !snoozed;
  const responseReminderIsActive = responseReminderOrdinal !== null
    && !(completedOrdinal !== null && completedOrdinal >= responseReminderOrdinal) && !snoozed;
  const dueCandidates: Array<{ ordinal: number; type: NonNullable<ApplicationReminder['dueType']> }> = [
    ...(isOpen && deadlineOrdinal !== null ? [{ ordinal: deadlineOrdinal, type: 'deadline' as const }] : []),
    ...(actionIsActive ? [{ ordinal: actionOrdinal!, type: 'action' as const }] : []),
    ...(isOpen && responseReminderIsActive ? [{ ordinal: responseReminderOrdinal!, type: 'response' as const }] : []),
  ];
  const due = dueCandidates.sort((a, b) => a.ordinal - b.ordinal)[0] ?? null;
  const dueDate = due ? ordinalDate(due.ordinal) : null;
  const overdue = isOpen && (
    (deadlineOrdinal !== null && todayOrdinal !== null && deadlineOrdinal < todayOrdinal)
    || (actionIsActive && actionOrdinal !== null && todayOrdinal !== null && actionOrdinal < todayOrdinal)
    || (responseReminderIsActive && daysWithoutResponse !== null && daysWithoutResponse >= 7)
  );
  const reminderIsDue = isOpen && due !== null && todayOrdinal !== null && due.ordinal <= todayOrdinal;
  const level: ApplicationReminderLevel = overdue ? 'overdue' : reminderIsDue ? 'remind' : 'none';
  return {
    level,
    label: level === 'overdue' ? 'Просрочено' : level === 'remind' ? 'Пора напомнить' : 'Нет напоминания',
    daysWithoutResponse,
    dueDate,
    dueType: due?.type ?? null,
  };
}

export function matchesReminderFilter(
  item: ApplicationTrackerRecord,
  filter: ApplicationTrackerFilters['reminder'],
  today: string,
): boolean {
  if (!filter || filter === 'all') return true;
  if (filter === 'no-response') return responseStatuses.has(item.status)
    && !hasReceivedResponse(item) && !reminderCompletedForCurrentCycle(item);
  const reminder = getApplicationReminder(item, today);
  if (filter === 'overdue') return reminder.level === 'overdue';
  if (filter === 'today') return reminder.level === 'remind' && reminder.dueDate === today;
  const todayOrdinal = dayOrdinal(today);
  const dueOrdinal = dayOrdinal(reminder.dueDate);
  return !terminalStatuses.has(item.status)
    && todayOrdinal !== null && dueOrdinal !== null
    && dueOrdinal > todayOrdinal && dueOrdinal <= todayOrdinal + 7;
}

function urgencyRank(item: ApplicationTrackerRecord, today: string): number {
  if (terminalStatuses.has(item.status)) return 5;
  const reminder = getApplicationReminder(item, today);
  if (reminder.level === 'overdue') return 0;
  if (reminder.level === 'remind') return 1;
  if (responseStatuses.has(item.status) && !hasReceivedResponse(item)
    && !reminderCompletedForCurrentCycle(item)) return 2;
  if (item.nextActionDate && item.nextActionDate >= today) return 3;
  return 4;
}

function compareApplicationUrgency(a: ApplicationTrackerRecord, b: ApplicationTrackerRecord, today: string): number {
    const rankDifference = urgencyRank(a, today) - urgencyRank(b, today);
    if (rankDifference !== 0) return rankDifference;
    const aReminder = getApplicationReminder(a, today);
    const bReminder = getApplicationReminder(b, today);
    if (aReminder.level === 'overdue' && bReminder.level === 'overdue') {
      return (bReminder.daysWithoutResponse ?? 0) - (aReminder.daysWithoutResponse ?? 0)
        || (aReminder.dueDate ?? '').localeCompare(bReminder.dueDate ?? '');
    }
    if (aReminder.dueDate && bReminder.dueDate) {
      return aReminder.dueDate.localeCompare(bReminder.dueDate) || b.addedAt.localeCompare(a.addedAt);
    }
    if (aReminder.dueDate) return -1;
    if (bReminder.dueDate) return 1;
    if (a.nextActionDate && b.nextActionDate) {
      return a.nextActionDate.localeCompare(b.nextActionDate) || b.addedAt.localeCompare(a.addedAt);
    }
    if (a.nextActionDate) return -1;
    if (b.nextActionDate) return 1;
    return b.addedAt.localeCompare(a.addedAt);
}

function sortByUrgency<T extends ApplicationTrackerRecord>(applications: readonly T[], today: string): T[] {
  return [...applications].sort((a, b) => compareApplicationUrgency(a, b, today));
}

export function getApplicationsRequiringAttention<T extends ApplicationTrackerRecord>(
  applications: readonly T[],
  today: string,
): T[] {
  return sortByUrgency(
    applications.filter((item) => getApplicationReminder(item, today).level !== 'none'),
    today,
  );
}

export function getApplicationReminderGroups<T extends ApplicationTrackerRecord>(
  applications: readonly T[],
  today: string,
): ApplicationReminderGroups<T> {
  const waitingForResponse = (item: T) => responseStatuses.has(item.status)
    && !hasReceivedResponse(item)
    && !reminderCompletedForCurrentCycle(item);
  const sorted = sortByUrgency(applications, today);
  const overdue = sorted.filter((item) => getApplicationReminder(item, today).level === 'overdue');
  const todayItems = sorted.filter((item) => getApplicationReminder(item, today).level === 'remind');
  const grouped = new Set([...overdue, ...todayItems]);
  const waiting = sorted.filter((item) => !grouped.has(item)
    && waitingForResponse(item));
  return { today: todayItems, overdue, waiting };
}

export function filterApplications<T extends ApplicationTrackerRecord>(
  applications: readonly T[],
  filters: ApplicationTrackerFilters,
  today = localToday(),
): T[] {
  const needle = filters.search?.trim().toLocaleLowerCase('ru') ?? '';
  return applications.filter((item) => {
    const searchable = [
      item.title,
      item.organization,
      item.category,
      item.status,
      item.link,
      item.comment,
      item.procurementNumber ?? '',
      item.nextActionDate ?? '',
      item.deadlineDate ?? '',
      item.nextActionText ?? '',
    ].join(' ').toLocaleLowerCase('ru');
    return (!needle || searchable.includes(needle))
      && (!filters.category || item.category === filters.category)
      && (!filters.status || item.status === filters.status)
      && matchesReminderFilter(item, filters.reminder, today);
  }).sort((a, b) => compareApplicationUrgency(a, b, today));
}

export function countApplications(applications: readonly Pick<ApplicationTrackerRecord, 'status'>[]) {
  return {
    total: applications.length,
    inProgress: applications.filter((item) => item.status === 'В работе').length,
    successful: applications.filter((item) => item.status === 'Успешно').length,
  };
}
