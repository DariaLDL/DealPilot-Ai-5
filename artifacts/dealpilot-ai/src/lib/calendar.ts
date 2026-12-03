import type { DealPilotCalendarEvent, DealPilotCalendarEventStatus } from "@workspace/api-client-react";

export type CalendarGridDay = {
  date: string;
  inMonth: boolean;
};

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateOnly(value: string): string {
  return value.slice(0, 10);
}

export function dateFromKey(value: string): Date {
  const [year, month, day] = dateOnly(value).split("-").map(Number);
  return new Date(year!, month! - 1, day!);
}

export function monthGridDays(year: number, month: number): CalendarGridDay[] {
  const firstDay = new Date(year, month - 1, 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month - 1, 1 - mondayOffset);
  return Array.from({ length: 42 }, (_, index) => {
    const current = new Date(gridStart);
    current.setDate(gridStart.getDate() + index);
    return {
      date: localDateKey(current),
      inMonth: current.getMonth() === month - 1 && current.getFullYear() === year,
    };
  });
}

export function weekDateKeys(selectedDate: string): string[] {
  const selected = dateFromKey(selectedDate);
  const mondayOffset = (selected.getDay() + 6) % 7;
  const monday = new Date(selected);
  monday.setDate(selected.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return localDateKey(date);
  });
}

export function getCalendarEventStatus(
  event: Pick<DealPilotCalendarEvent, "dueDate" | "status" | "taskStatus">,
  today: string,
): DealPilotCalendarEventStatus {
  const dueDate = dateOnly(event.dueDate);
  if (event.status === "Выполнено") return "Выполнено";
  if (dueDate < today) return "Просрочено";
  return event.status === "Просрочено"
    ? event.taskStatus ?? "Запланировано"
    : event.status;
}

const statusOrder: Record<DealPilotCalendarEventStatus, number> = {
  Просрочено: 0,
  "В работе": 1,
  Запланировано: 2,
  Выполнено: 3,
};

export function getWeekEvents(
  events: readonly DealPilotCalendarEvent[],
  selectedDate: string,
  today: string,
): DealPilotCalendarEvent[] {
  const [start, end] = [weekDateKeys(selectedDate)[0]!, weekDateKeys(selectedDate)[6]!];
  return events
    .filter((event) => {
      const date = dateOnly(event.dueDate);
      return date >= start && date <= end;
    })
    .slice()
    .sort((a, b) => {
      const dateDifference = dateOnly(a.dueDate).localeCompare(dateOnly(b.dueDate));
      if (dateDifference) return dateDifference;
      return statusOrder[getCalendarEventStatus(a, today)]
        - statusOrder[getCalendarEventStatus(b, today)]
        || a.title.localeCompare(b.title, "ru");
    });
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const shifted = new Date(year, month - 1 + delta, 1);
  return { year: shifted.getFullYear(), month: shifted.getMonth() + 1 };
}

export function calendarEventTypeLabel(eventType: DealPilotCalendarEvent["eventType"]): string {
  switch (eventType) {
    case "procurement": return "Срок закупки";
    case "application_contact": return "Контакт по заявке";
    case "client_order": return "Заказ клиента";
    case "personal_task": return "Личная задача";
  }
}

export function isEditableCalendarTask(event: DealPilotCalendarEvent): boolean {
  return event.eventType === "personal_task" || event.eventType === "client_order";
}
