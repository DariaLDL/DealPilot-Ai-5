import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calendarDateInputValue,
  countApplications,
  applicationInput,
  addCalendarDays,
  filterApplications,
  getApplicationReminder,
  getApplicationDeadline,
  getApplicationReminderGroups,
  getApplicationsRequiringAttention,
  type ApplicationTrackerRecord,
} from './my-applications.ts';

const records: ApplicationTrackerRecord[] = [
  {
    title: 'Frontend developer',
    category: 'Вакансия',
    organization: 'Студия Вектор',
    link: 'https://example.org/jobs/frontend',
    status: 'Ожидаю ответа',
    nextActionDate: '2026-11-20',
    comment: 'Написать рекрутеру',
    addedAt: '2026-11-01T10:00:00.000Z',
  },
  {
    title: 'Редизайн сайта',
    category: 'Фриланс-заказ',
    organization: 'ООО Альфа',
    link: '',
    status: 'В работе',
    nextActionDate: null,
    comment: 'Передать макет',
    addedAt: '2026-11-02T10:00:00.000Z',
  },
  {
    title: 'Олимпиада по дизайну',
    category: 'Олимпиада',
    organization: 'Университет',
    link: '',
    status: 'Успешно',
    nextActionDate: null,
    comment: '',
    addedAt: '2026-10-20T10:00:00.000Z',
  },
];

test('application search and category/status filters compose without mutating input', () => {
  const result = filterApplications(records, {
    search: 'АЛЬФА',
    category: 'Фриланс-заказ',
    status: 'В работе',
  });
  assert.deepEqual(result.map(({ title }) => title), ['Редизайн сайта']);
  assert.deepEqual(records.map(({ title }) => title), [
    'Frontend developer',
    'Редизайн сайта',
    'Олимпиада по дизайну',
  ]);
});

test('search includes links and comments; next actions sort before records without a date', () => {
  assert.equal(filterApplications(records, { search: 'example.org' }).length, 1);
  assert.equal(filterApplications(records, { search: 'макет' }).length, 1);
  assert.deepEqual(filterApplications(records, {}).map(({ title }) => title), [
    'Frontend developer',
    'Редизайн сайта',
    'Олимпиада по дизайну',
  ]);
});

test('summary counts exactly total, in-work, and successful statuses', () => {
  assert.deepEqual(countApplications(records), {
    total: 3,
    inProgress: 1,
    successful: 1,
  });
});

test('calendar dates returned as ISO timestamps reopen safely in date inputs', () => {
  assert.equal(calendarDateInputValue('2026-11-30T00:00:00.000Z'), '2026-11-30');
  assert.equal(calendarDateInputValue('2026-11-30'), '2026-11-30');
  assert.equal(calendarDateInputValue(null), null);
});

test('repeat-contact update payload preserves the record and sends calendar dates only', () => {
  const data = applicationInput({
    ...records[0]!,
    lastContactDate: '2026-11-01T00:00:00.000Z',
  });
  assert.deepEqual(data, {
    title: 'Frontend developer',
    category: 'Вакансия',
    organization: 'Студия Вектор',
    link: 'https://example.org/jobs/frontend',
    status: 'Ожидаю ответа',
    sentDate: null,
    lastContactDate: '2026-11-01',
    deadlineDate: null,
    nextActionText: '',
    nextActionDate: '2026-11-20',
    reminderSnoozedUntil: null,
    reminderCompletedDate: null,
    orderAmount: null,
    paidAmount: null,
    procurementNumber: null,
    procurementAmount: null,
    procurementCurrency: null,
    procurementDeadline: null,
    linkedProcurementSource: null,
    linkedProcurementId: null,
    preparationChecklist: [],
    participationDecision: null,
    participationReason: '',
    responseDate: null,
    responseResult: null,
    completionDate: null,
    comment: 'Написать рекрутеру',
  });
});

test('repeat-contact payload preserves financial and response analytics fields', () => {
  const payload = applicationInput({
    title: 'Заказ дизайна',
    category: 'Фриланс-заказ',
    organization: 'Клиент',
    link: '',
    status: 'В работе',
    sentDate: '2026-10-01T00:00:00.000Z',
    lastContactDate: '2026-10-10',
    nextActionDate: null,
    orderAmount: 1250.5,
    paidAmount: 400,
    responseDate: '2026-10-05T00:00:00.000Z',
    responseResult: 'Положительный',
    completionDate: null,
    comment: 'Частичная предоплата',
    addedAt: '2026-10-01T00:00:00.000Z',
  });
  assert.deepEqual({
    sentDate: payload.sentDate,
    orderAmount: payload.orderAmount,
    paidAmount: payload.paidAmount,
    responseDate: payload.responseDate,
    responseResult: payload.responseResult,
    completionDate: payload.completionDate,
  }, {
    sentDate: '2026-10-01',
    orderAmount: 1250.5,
    paidAmount: 400,
    responseDate: '2026-10-05',
    responseResult: 'Положительный',
    completionDate: null,
  });
});

test('repeat-contact payload preserves procurement fields and its origin link', () => {
  const payload = applicationInput({
    ...records[0]!,
    category: 'Закупка',
    procurementNumber: 'TEST-2026-001',
    procurementAmount: 850000,
    procurementCurrency: 'RUB',
    procurementDeadline: '2026-12-01T00:00:00.000Z',
    linkedProcurementSource: 'imported',
    linkedProcurementId: '3d3f8b92-64ce-4cdd-866e-6445b499b462',
  });
  assert.equal(payload.procurementNumber, 'TEST-2026-001');
  assert.equal(payload.procurementAmount, 850000);
  assert.equal(payload.procurementCurrency, 'RUB');
  assert.equal(payload.procurementDeadline, '2026-12-01');
  assert.equal(payload.deadlineDate, '2026-12-01');
  assert.equal(payload.nextActionText, '');
  assert.equal(payload.linkedProcurementSource, 'imported');
  assert.equal(payload.linkedProcurementId, '3d3f8b92-64ce-4cdd-866e-6445b499b462');
});

test('response reminders begin after three calendar days and become overdue after seven', () => {
  const waiting: ApplicationTrackerRecord = {
    ...records[0]!,
    status: 'Ожидаю ответа',
    lastContactDate: '2026-11-01',
    nextActionDate: null,
  };
  assert.deepEqual(getApplicationReminder(waiting, '2026-11-03'), {
    level: 'none',
    label: 'Нет напоминания',
    daysWithoutResponse: 2,
    dueDate: '2026-11-04',
    dueType: 'response',
  });
  assert.deepEqual(getApplicationReminder(waiting, '2026-11-04'), {
    level: 'remind',
    label: 'Пора напомнить',
    daysWithoutResponse: 3,
    dueDate: '2026-11-04',
    dueType: 'response',
  });
  assert.deepEqual(getApplicationReminder(waiting, '2026-11-08'), {
    level: 'overdue',
    label: 'Просрочено',
    daysWithoutResponse: 7,
    dueDate: '2026-11-04',
    dueType: 'response',
  });
});

test('an earlier next action drives the reminder date and becomes overdue the next day', () => {
  const scheduled: ApplicationTrackerRecord = {
    ...records[0]!,
    status: 'Отправлено',
    lastContactDate: '2026-11-01',
    nextActionDate: '2026-11-02',
  };
  assert.equal(getApplicationReminder(scheduled, '2026-11-02').level, 'remind');
  assert.equal(getApplicationReminder(scheduled, '2026-11-02').dueDate, '2026-11-02');
  assert.equal(getApplicationReminder(scheduled, '2026-11-03').level, 'overdue');
});

test('missing contact date does not infer elapsed time from the added date', () => {
  const unknownContact: ApplicationTrackerRecord = {
    ...records[0]!,
    status: 'Отправлено',
    lastContactDate: null,
    nextActionDate: null,
  };
  assert.deepEqual(getApplicationReminder(unknownContact, '2026-11-30'), {
    level: 'none',
    label: 'Нет напоминания',
    daysWithoutResponse: null,
    dueDate: null,
    dueType: null,
  });
});

test('today, overdue, and no-response filters return distinct matching records', () => {
  const testRecords: ApplicationTrackerRecord[] = [
    { ...records[0]!, title: 'Сегодня', status: 'Отправлено', lastContactDate: '2026-11-01', nextActionDate: null },
    { ...records[0]!, title: 'Просрочено', status: 'Ожидаю ответа', lastContactDate: '2026-10-20', nextActionDate: null },
    { ...records[1]!, title: 'Без срока', status: 'Ожидаю ответа', lastContactDate: null, nextActionDate: null },
    { ...records[1]!, title: 'Задача на сегодня', status: 'В работе', lastContactDate: null, nextActionDate: '2026-11-04' },
  ];
  assert.deepEqual(filterApplications(testRecords, { reminder: 'today' }, '2026-11-04').map((item) => item.title), ['Задача на сегодня', 'Сегодня']);
  assert.deepEqual(filterApplications(testRecords, { reminder: 'overdue' }, '2026-11-04').map((item) => item.title), ['Просрочено']);
  assert.deepEqual(filterApplications(testRecords, { reminder: 'no-response' }, '2026-11-04').map((item) => item.title), ['Просрочено', 'Сегодня', 'Без срока']);
  assert.deepEqual(getApplicationsRequiringAttention(testRecords, '2026-11-04').map((item) => item.title), ['Просрочено', 'Задача на сегодня', 'Сегодня']);
});

test('terminal records do not continue generating reminders', () => {
  const completed: ApplicationTrackerRecord = {
    ...records[0]!,
    status: 'Успешно',
    lastContactDate: '2026-10-01',
    nextActionDate: '2026-10-02',
  };
  assert.equal(getApplicationReminder(completed, '2026-11-04').level, 'none');
});

test('calendar snooze adds one day without timezone drift', () => {
  assert.equal(addCalendarDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addCalendarDays('2027-01-01', 1), '2027-01-02');
});

test('reminder queues separate due-today, overdue and response-waiting records', () => {
  const groups = getApplicationReminderGroups([
    { ...records[0]!, title: 'Ожидаю', status: 'Ожидаю ответа', lastContactDate: '2026-11-03', nextActionDate: null },
    { ...records[0]!, title: 'Сегодня', status: 'Отправлено', lastContactDate: '2026-11-01', nextActionDate: null },
    { ...records[0]!, title: 'Просрочено', status: 'Ожидаю ответа', lastContactDate: '2026-10-20', nextActionDate: null },
    { ...records[1]!, title: 'В работе без ответа', status: 'В работе', nextActionDate: null },
  ], '2026-11-04');
  assert.deepEqual(groups.today.map((item) => item.title), ['Сегодня']);
  assert.deepEqual(groups.overdue.map((item) => item.title), ['Просрочено']);
  assert.deepEqual(groups.waiting.map((item) => item.title), ['Ожидаю']);
});

test('snoozed reminders wait until tomorrow and completed reminders stay closed until renewed contact', () => {
  const base = {
    ...records[0]!,
    status: 'Ожидаю ответа',
    lastContactDate: '2026-11-01',
    nextActionDate: null,
  };
  const snoozed = { ...base, nextActionDate: '2026-11-05', reminderSnoozedUntil: '2026-11-05' };
  assert.equal(getApplicationReminder(snoozed, '2026-11-04').level, 'none');
  assert.equal(getApplicationReminder(snoozed, '2026-11-05').level, 'remind');

  const completed = { ...base, reminderCompletedDate: '2026-11-04' };
  assert.equal(getApplicationReminder(completed, '2026-11-10').level, 'none');
  assert.deepEqual(getApplicationReminderGroups([completed], '2026-11-10').waiting, []);
  const renewed = { ...completed, lastContactDate: '2026-11-10', reminderCompletedDate: null };
  assert.equal(getApplicationReminder(renewed, '2026-11-13').level, 'remind');
});

test('recorded responses stop no-response reminders', () => {
  const responded = {
    ...records[0]!,
    status: 'Ожидаю ответа',
    lastContactDate: '2026-10-01',
    responseDate: '2026-10-03',
  };
  assert.equal(getApplicationReminder(responded, '2026-11-04').level, 'none');
  assert.deepEqual(getApplicationReminderGroups([responded], '2026-11-04').waiting, []);
});

test('submission deadline and next action remain distinct and drive urgent filters', () => {
  const items: ApplicationTrackerRecord[] = [
    {
      ...records[0]!,
      title: 'Просроченная заявка',
      status: 'В работе',
      deadlineDate: '2026-11-03',
      nextActionText: 'Проверить смету',
      nextActionDate: '2026-11-06',
    },
    {
      ...records[0]!,
      title: 'Срок сегодня',
      status: 'Отправлено',
      deadlineDate: '2026-11-04',
      nextActionText: 'Запросить документы',
      nextActionDate: '2026-11-05',
    },
    {
      ...records[0]!,
      title: 'В течение недели',
      status: 'В работе',
      deadlineDate: '2026-11-10',
      nextActionText: 'Согласовать бюджет',
      nextActionDate: '2026-11-07',
    },
    {
      ...records[0]!,
      title: 'Уже завершена',
      status: 'Успешно',
      deadlineDate: '2026-11-02',
      nextActionText: 'Не должно напоминать',
      nextActionDate: '2026-11-02',
    },
    {
      ...records[1]!,
      title: 'Без дат',
      status: 'Найдено',
      deadlineDate: null,
      nextActionText: '',
      nextActionDate: null,
    },
  ];
  const today = '2026-11-04';

  assert.equal(getApplicationDeadline(items[0]!), '2026-11-03');
  assert.deepEqual(filterApplications(items, { reminder: 'overdue' }, today).map((item) => item.title), ['Просроченная заявка']);
  assert.deepEqual(filterApplications(items, { reminder: 'today' }, today).map((item) => item.title), ['Срок сегодня']);
  assert.deepEqual(filterApplications(items, { reminder: 'next-7-days' }, today).map((item) => item.title), ['В течение недели']);
  assert.deepEqual(filterApplications(items, {}, today).map((item) => item.title).sort(), [
    'Без дат', 'В течение недели', 'Просроченная заявка', 'Срок сегодня', 'Уже завершена',
  ]);
  assert.equal(getApplicationReminder(items[3]!, today).level, 'none');
  assert.equal(getApplicationReminder(items[0]!, today).dueType, 'deadline');
  assert.equal(getApplicationReminder(items[1]!, today).dueDate, '2026-11-04');
});

test('legacy procurement deadlines fill the new deadline field without losing source data', () => {
  const item = {
    ...records[0]!,
    category: 'Закупка',
    procurementDeadline: '2026-11-09T00:00:00.000Z',
    deadlineDate: null,
    nextActionText: 'Запросить документы',
  };
  assert.equal(getApplicationDeadline(item), '2026-11-09');
  const payload = applicationInput(item);
  assert.equal(payload.deadlineDate, '2026-11-09');
  assert.equal(payload.nextActionText, 'Запросить документы');
});
