import { and, asc, eq, isNotNull } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  dealpilotApplications,
  dealpilotCalendarTasks,
  importedProcurements,
} from "@workspace/db";
import {
  CreateDealPilotCalendarTaskBody,
  CreateDealPilotCalendarTaskResponse,
  DeleteDealPilotCalendarTaskParams,
  GetDealPilotCalendarResponse,
  UpdateDealPilotCalendarTaskBody,
  UpdateDealPilotCalendarTaskParams,
  UpdateDealPilotCalendarTaskResponse,
} from "@workspace/api-zod";
import { dealpilotWorkspace } from "../middlewares/dealpilot-workspace";

const router: IRouter = Router();
router.use(dealpilotWorkspace);

type CalendarStatus = "Запланировано" | "В работе" | "Выполнено" | "Просрочено";
type TaskStatus = "Запланировано" | "В работе" | "Выполнено";
type CalendarEvent = {
  id: string;
  sourceId: string;
  eventType: "procurement" | "application_contact" | "personal_task" | "client_order";
  title: string;
  description: string;
  dueDate: string;
  status: CalendarStatus;
  taskStatus: TaskStatus | null;
  clientName: string;
  sourceLabel: string;
  sourcePath: string;
  sourceUrl: string;
};

function todayInMoscow(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const field = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${field("year")}-${field("month")}-${field("day")}`;
}

function datedStatus(dueDate: string, status: TaskStatus, today: string): CalendarStatus {
  if (status === "Выполнено") return status;
  return dueDate < today ? "Просрочено" : status;
}

function taskEvent(
  task: typeof dealpilotCalendarTasks.$inferSelect,
  today: string,
): CalendarEvent {
  const eventType = task.taskType === "client_order" ? "client_order" : "personal_task";
  const taskStatus = task.status as TaskStatus;
  return {
    id: `task:${task.id}`,
    sourceId: task.id,
    eventType,
    title: task.title,
    description: task.description,
    dueDate: task.dueDate,
    status: datedStatus(task.dueDate, taskStatus, today),
    taskStatus,
    clientName: task.clientName,
    sourceLabel: eventType === "client_order" ? "Заказ клиента" : "Личная задача",
    sourcePath: "",
    sourceUrl: "",
  };
}

function validDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function inputDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function validateTaskInput(input: {
  title: string;
  dueDate: Date;
  taskType: string;
  clientName: string;
  status: string;
}): string | null {
  if (!input.title.trim()) return "Укажите название задачи.";
  if (!validDateOnly(inputDate(input.dueDate))) return "Укажите корректную дату.";
  if (input.taskType === "client_order" && !input.clientName.trim()) {
    return "Укажите клиента для срока выполнения заказа.";
  }
  if (!["personal", "client_order"].includes(input.taskType)) return "Неизвестный тип задачи.";
  if (!["Запланировано", "В работе", "Выполнено"].includes(input.status)) {
    return "Выберите корректный статус задачи.";
  }
  return null;
}

router.get("/dealpilot/calendar", async (_req, res): Promise<void> => {
  const workspaceId = res.locals.workspaceId as string;
  const [applications, procurements, tasks] = await Promise.all([
    db.select().from(dealpilotApplications)
      .where(and(
        eq(dealpilotApplications.workspaceId, workspaceId),
        isNotNull(dealpilotApplications.nextActionDate),
      )),
    db.select().from(importedProcurements)
      .where(and(
        eq(importedProcurements.workspaceId, workspaceId),
        eq(importedProcurements.isTest, false),
      )),
    db.select().from(dealpilotCalendarTasks)
      .where(eq(dealpilotCalendarTasks.workspaceId, workspaceId))
      .orderBy(asc(dealpilotCalendarTasks.dueDate)),
  ]);

  const today = todayInMoscow();
  const events: CalendarEvent[] = [
    ...procurements.map((item): CalendarEvent => {
      const completed = item.status === "Закрыта"
        || item.favoriteWorkStatus === "Подана заявка"
        || item.favoriteWorkStatus === "Отказались";
      const baseStatus: TaskStatus = completed
        ? "Выполнено"
        : item.favoriteWorkStatus === "Готовлю заявку"
          ? "В работе"
          : "Запланировано";
      const details = [
        item.buyer,
        item.region,
        item.procurementNumber ? `№ ${item.procurementNumber}` : "",
        item.platform,
        "Источник не проверен — сверяйте сведения по первоисточнику.",
      ].filter(Boolean).join(" · ");
      return {
        id: `procurement:${item.id}`,
        sourceId: item.id,
        eventType: "procurement",
        title: item.title,
        description: details,
        dueDate: item.deadline,
        status: datedStatus(item.deadline, baseStatus, today),
        taskStatus: null,
        clientName: item.buyer,
        sourceLabel: "Импортированная закупка",
        sourcePath: `/real?open=${encodeURIComponent(item.id)}`,
        sourceUrl: item.sourceUrl,
      };
    }),
    ...applications.flatMap((item): CalendarEvent[] => {
      if (!item.nextActionDate) return [];
      const completed = item.reminderCompletedDate === item.nextActionDate
        || item.status === "Успешно"
        || item.status === "Отказ";
      const baseStatus: TaskStatus = completed
        ? "Выполнено"
        : item.status === "В работе"
          ? "В работе"
          : "Запланировано";
      return [{
        id: `application:${item.id}`,
        sourceId: item.id,
        eventType: "application_contact",
        title: item.title,
        description: [item.category, item.organization, item.comment].filter(Boolean).join(" · "),
        dueDate: item.nextActionDate,
        status: datedStatus(item.nextActionDate, baseStatus, today),
        taskStatus: null,
        clientName: item.organization,
        sourceLabel: "Следующий контакт",
        sourcePath: `/my-applications?open=${encodeURIComponent(item.id)}`,
        sourceUrl: item.link,
      }];
    }),
    ...tasks.map((task) => taskEvent(task, today)),
  ].filter((event) => validDateOnly(event.dueDate));

  events.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, "ru"));
  res.json(GetDealPilotCalendarResponse.parse({ events }));
});

router.post("/dealpilot/calendar/tasks", async (req, res): Promise<void> => {
  const parsed = CreateDealPilotCalendarTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const validationError = validateTaskInput(parsed.data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const [task] = await db.insert(dealpilotCalendarTasks).values({
    workspaceId: res.locals.workspaceId as string,
    title: parsed.data.title.trim(),
    description: parsed.data.description.trim(),
    dueDate: inputDate(parsed.data.dueDate),
    taskType: parsed.data.taskType,
    clientName: parsed.data.taskType === "client_order" ? parsed.data.clientName.trim() : "",
    status: parsed.data.status,
    updatedAt: new Date(),
  }).returning();
  const event = taskEvent(task!, todayInMoscow());
  res.status(201).json(CreateDealPilotCalendarTaskResponse.parse(event));
});

router.put("/dealpilot/calendar/tasks/:taskId", async (req, res): Promise<void> => {
  const params = UpdateDealPilotCalendarTaskParams.safeParse(req.params);
  const parsed = UpdateDealPilotCalendarTaskBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Проверьте идентификатор и поля задачи." });
    return;
  }
  const validationError = validateTaskInput(parsed.data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const [updated] = await db.update(dealpilotCalendarTasks)
    .set({
      title: parsed.data.title.trim(),
      description: parsed.data.description.trim(),
      dueDate: inputDate(parsed.data.dueDate),
      taskType: parsed.data.taskType,
      clientName: parsed.data.taskType === "client_order" ? parsed.data.clientName.trim() : "",
      status: parsed.data.status,
      updatedAt: new Date(),
    })
    .where(and(
      eq(dealpilotCalendarTasks.id, params.data.taskId),
      eq(dealpilotCalendarTasks.workspaceId, res.locals.workspaceId as string),
    ))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Задача не найдена в этом рабочем пространстве." });
    return;
  }
  res.json(UpdateDealPilotCalendarTaskResponse.parse(taskEvent(updated, todayInMoscow())));
});

router.delete("/dealpilot/calendar/tasks/:taskId", async (req, res): Promise<void> => {
  const params = DeleteDealPilotCalendarTaskParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(dealpilotCalendarTasks)
    .where(and(
      eq(dealpilotCalendarTasks.id, params.data.taskId),
      eq(dealpilotCalendarTasks.workspaceId, res.locals.workspaceId as string),
    ))
    .returning({ id: dealpilotCalendarTasks.id });
  if (!deleted) {
    res.status(404).json({ error: "Задача не найдена в этом рабочем пространстве." });
    return;
  }
  res.sendStatus(204);
});

export default router;
