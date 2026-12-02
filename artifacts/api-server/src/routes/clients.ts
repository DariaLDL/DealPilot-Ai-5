import { and, asc, eq } from "drizzle-orm";
import { Router, type IRouter, type Response } from "express";
import {
  db,
  dealpilotApplications,
  dealpilotClientActivities,
  dealpilotClientAttachments,
  dealpilotClients,
  dealPilotClientStages,
} from "@workspace/db";
import {
  CreateDealPilotClientActivityBody,
  CreateDealPilotClientActivityParams,
  CreateDealPilotClientActivityResponse,
  CreateDealPilotClientBody,
  CreateDealPilotClientResponse,
  DeleteDealPilotClientParams,
  GetDealPilotClientsResponse,
  UpdateDealPilotClientBody,
  UpdateDealPilotClientParams,
  UpdateDealPilotClientResponse,
} from "@workspace/api-zod";
import { dealpilotWorkspace } from "../middlewares/dealpilot-workspace";

const router: IRouter = Router();
router.use(dealpilotWorkspace);

const dateOnly = (value: string | null): string | null => {
  if (value === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "invalid";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  return date.getFullYear() === year && date.getMonth() === month! - 1 && date.getDate() === day
    ? value
    : "invalid";
};

const calendarDate = (value: Date | string | null): string | null => {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
};

const validateClient = (input: {
  name: string;
  email: string;
  budget: number | null;
  inquiryDate: string;
  lastContactDate: string | null;
  nextContactDate: string | null;
  reminderSnoozedUntil: string | null;
  reminderCompletedDate: string | null;
  stage: string;
}): string | null => {
  if (!input.name.trim()) return "Укажите название клиента.";
  if (!dealPilotClientStages.includes(input.stage as (typeof dealPilotClientStages)[number])) {
    return "Выберите этап из списка.";
  }
  if (input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return "Проверьте адрес электронной почты.";
  }
  if (input.budget !== null) {
    const precision = Math.abs(input.budget * 100 - Math.round(input.budget * 100));
    if (!Number.isFinite(input.budget) || input.budget < 0 || input.budget > 999999999999.99
      || precision > Number.EPSILON * Math.max(1, Math.abs(input.budget * 100))) {
      return "Бюджет должен быть неотрицательной суммой до 999 999 999 999,99 ₽.";
    }
  }
  const dates = [
    input.inquiryDate,
    input.lastContactDate,
    input.nextContactDate,
    input.reminderSnoozedUntil,
    input.reminderCompletedDate,
  ];
  if (dates.some((value) => dateOnly(value) === "invalid")) {
    return "Проверьте даты: используйте календарную дату в формате ГГГГ-ММ-ДД.";
  }
  return null;
};

const workspaceIdOf = (res: Response) =>
  res.locals.workspaceId as string;

const serializeAttachment = (row: typeof dealpilotClientAttachments.$inferSelect) => ({
  id: row.id,
  name: row.name,
  objectPath: row.objectPath,
  contentType: row.contentType,
  sizeBytes: Number(row.sizeBytes),
  createdAt: row.createdAt.toISOString(),
});

const serializeActivity = (
  row: typeof dealpilotClientActivities.$inferSelect,
  attachments: (typeof dealpilotClientAttachments.$inferSelect)[] = [],
) => ({
  id: row.id,
  clientId: row.clientId,
  type: row.type,
  content: row.content,
  fromStage: row.fromStage,
  toStage: row.toStage,
  createdAt: row.createdAt.toISOString(),
  attachments: attachments.map(serializeAttachment),
});

const serializeClient = (
  row: typeof dealpilotClients.$inferSelect,
  activities: (typeof dealpilotClientActivities.$inferSelect)[] = [],
  attachments: (typeof dealpilotClientAttachments.$inferSelect)[] = [],
) => ({
  ...row,
  budget: row.budget === null ? null : Number(row.budget),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  activities: activities.map((activity) => serializeActivity(
    activity,
    attachments.filter((attachment) => attachment.activityId === activity.id),
  )),
});

const linkedApplicationIsInWorkspace = async (applicationId: string | null, workspaceId: string) => {
  if (applicationId === null) return true;
  const [application] = await db.select({ id: dealpilotApplications.id })
    .from(dealpilotApplications)
    .where(and(
      eq(dealpilotApplications.id, applicationId),
      eq(dealpilotApplications.workspaceId, workspaceId),
    ));
  return Boolean(application);
};

router.get("/dealpilot/clients", async (_req, res): Promise<void> => {
  const workspaceId = workspaceIdOf(res);
  const [clients, activities, attachments] = await Promise.all([
    db.select().from(dealpilotClients)
      .where(eq(dealpilotClients.workspaceId, workspaceId))
      .orderBy(asc(dealpilotClients.inquiryDate), asc(dealpilotClients.createdAt)),
    db.select().from(dealpilotClientActivities)
      .where(eq(dealpilotClientActivities.workspaceId, workspaceId))
      .orderBy(asc(dealpilotClientActivities.createdAt)),
    db.select().from(dealpilotClientAttachments)
      .where(eq(dealpilotClientAttachments.workspaceId, workspaceId)),
  ]);
  const response = {
    clients: clients.map((client) => serializeClient(
      client,
      activities.filter((activity) => activity.clientId === client.id),
      attachments.filter((attachment) => attachment.clientId === client.id),
    )),
  };
  res.json(GetDealPilotClientsResponse.parse(response));
});

router.post("/dealpilot/clients", async (req, res): Promise<void> => {
  const parsed = CreateDealPilotClientBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const data = {
    ...parsed.data,
    inquiryDate: calendarDate(parsed.data.inquiryDate)!,
    lastContactDate: calendarDate(parsed.data.lastContactDate),
    nextContactDate: calendarDate(parsed.data.nextContactDate),
    reminderSnoozedUntil: calendarDate(parsed.data.reminderSnoozedUntil),
    reminderCompletedDate: calendarDate(parsed.data.reminderCompletedDate),
  };
  const validationError = validateClient(data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const workspaceId = workspaceIdOf(res);
  if (!await linkedApplicationIsInWorkspace(data.linkedApplicationId, workspaceId)) {
    res.status(400).json({ error: "Связанная заявка не найдена в этом рабочем пространстве." });
    return;
  }
  const saved = await db.transaction(async (tx) => {
    const [client] = await tx.insert(dealpilotClients).values({
      ...data,
      name: data.name.trim(),
      contact: data.contact.trim(),
      telegram: data.telegram.trim(),
      email: data.email.trim(),
      service: data.service.trim(),
      notes: data.notes.trim(),
      workspaceId,
      updatedAt: new Date(),
    }).returning();
    await tx.insert(dealpilotClientActivities).values({
      workspaceId,
      clientId: client!.id,
      type: "этап",
      content: "Клиент добавлен в CRM.",
      fromStage: null,
      toStage: client!.stage,
    });
    return client!;
  });
  const response = serializeClient(saved, await db.select().from(dealpilotClientActivities)
    .where(and(
      eq(dealpilotClientActivities.workspaceId, workspaceId),
      eq(dealpilotClientActivities.clientId, saved.id),
    )));
  res.status(201).json(CreateDealPilotClientResponse.parse(response));
});

router.put("/dealpilot/clients/:clientId", async (req, res): Promise<void> => {
  const params = UpdateDealPilotClientParams.safeParse(req.params);
  const parsed = UpdateDealPilotClientBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const data = {
    ...parsed.data,
    inquiryDate: calendarDate(parsed.data.inquiryDate)!,
    lastContactDate: calendarDate(parsed.data.lastContactDate),
    nextContactDate: calendarDate(parsed.data.nextContactDate),
    reminderSnoozedUntil: calendarDate(parsed.data.reminderSnoozedUntil),
    reminderCompletedDate: calendarDate(parsed.data.reminderCompletedDate),
  };
  const validationError = validateClient(data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const workspaceId = workspaceIdOf(res);
  if (!await linkedApplicationIsInWorkspace(data.linkedApplicationId, workspaceId)) {
    res.status(400).json({ error: "Связанная заявка не найдена в этом рабочем пространстве." });
    return;
  }
  const currentRows = await db.select().from(dealpilotClients).where(and(
    eq(dealpilotClients.id, params.data.clientId),
    eq(dealpilotClients.workspaceId, workspaceId),
  ));
  const current = currentRows[0];
  if (!current) {
    res.status(404).json({ error: "Клиент не найден в этом рабочем пространстве." });
    return;
  }
  const saved = await db.transaction(async (tx) => {
    const [client] = await tx.update(dealpilotClients).set({
      ...data,
      name: data.name.trim(),
      contact: data.contact.trim(),
      telegram: data.telegram.trim(),
      email: data.email.trim(),
      service: data.service.trim(),
      notes: data.notes.trim(),
      updatedAt: new Date(),
    }).where(and(
      eq(dealpilotClients.id, params.data.clientId),
      eq(dealpilotClients.workspaceId, workspaceId),
    )).returning();
    if (client && client.stage !== current.stage) {
      await tx.insert(dealpilotClientActivities).values({
        workspaceId,
        clientId: client.id,
        type: "этап",
        content: `Этап изменён: ${current.stage} → ${client.stage}.`,
        fromStage: current.stage,
        toStage: client.stage,
      });
    }
    return client;
  });
  if (!saved) {
    res.status(404).json({ error: "Клиент не найден в этом рабочем пространстве." });
    return;
  }
  const [activities, attachments] = await Promise.all([
    db.select().from(dealpilotClientActivities).where(and(
      eq(dealpilotClientActivities.workspaceId, workspaceId),
      eq(dealpilotClientActivities.clientId, saved.id),
    )),
    db.select().from(dealpilotClientAttachments).where(and(
      eq(dealpilotClientAttachments.workspaceId, workspaceId),
      eq(dealpilotClientAttachments.clientId, saved.id),
    )),
  ]);
  res.json(UpdateDealPilotClientResponse.parse(serializeClient(saved, activities, attachments)));
});

router.delete("/dealpilot/clients/:clientId", async (req, res): Promise<void> => {
  const params = DeleteDealPilotClientParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(dealpilotClients).where(and(
    eq(dealpilotClients.id, params.data.clientId),
    eq(dealpilotClients.workspaceId, workspaceIdOf(res)),
  )).returning({ id: dealpilotClients.id });
  if (!deleted) {
    res.status(404).json({ error: "Клиент не найден в этом рабочем пространстве." });
    return;
  }
  res.sendStatus(204);
});

router.post("/dealpilot/clients/:clientId/activities", async (req, res): Promise<void> => {
  const params = CreateDealPilotClientActivityParams.safeParse(req.params);
  const parsed = CreateDealPilotClientActivityBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const workspaceId = workspaceIdOf(res);
  const [client] = await db.select({ id: dealpilotClients.id })
    .from(dealpilotClients)
    .where(and(
      eq(dealpilotClients.id, params.data.clientId),
      eq(dealpilotClients.workspaceId, workspaceId),
    ));
  if (!client) {
    res.status(404).json({ error: "Клиент не найден в этом рабочем пространстве." });
    return;
  }
  const saved = await db.transaction(async (tx) => {
    const [activity] = await tx.insert(dealpilotClientActivities).values({
      workspaceId,
      clientId: params.data.clientId,
      type: parsed.data.type,
      content: parsed.data.content.trim(),
      fromStage: null,
      toStage: null,
    }).returning();
    if (parsed.data.type === "сообщение") {
      await tx.update(dealpilotClients).set({
        lastContactDate: new Date().toISOString().slice(0, 10),
        reminderSnoozedUntil: null,
        reminderCompletedDate: null,
        updatedAt: new Date(),
      }).where(and(
        eq(dealpilotClients.id, params.data.clientId),
        eq(dealpilotClients.workspaceId, workspaceId),
      ));
    }
    return activity!;
  });
  res.status(201).json(CreateDealPilotClientActivityResponse.parse(serializeActivity(saved)));
});

export default router;
