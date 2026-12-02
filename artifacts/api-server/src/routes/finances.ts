import { and, asc, desc, eq } from "drizzle-orm";
import { Router, type IRouter, type Response } from "express";
import {
  db,
  dealpilotApplications,
  dealpilotClients,
  dealpilotFinanceEntries,
  dealpilotFinanceGoals,
  dealpilotFinanceProjects,
} from "@workspace/db";
import {
  CreateDealPilotFinanceEntryBody,
  CreateDealPilotFinanceEntryParams,
  CreateDealPilotFinanceEntryResponse,
  CreateDealPilotFinanceProjectBody,
  CreateDealPilotFinanceProjectResponse,
  DeleteDealPilotFinanceEntryParams,
  DeleteDealPilotFinanceProjectParams,
  GetDealPilotFinancesResponse,
  SaveDealPilotFinanceGoalBody,
  SaveDealPilotFinanceGoalResponse,
  UpdateDealPilotFinanceEntryBody,
  UpdateDealPilotFinanceEntryParams,
  UpdateDealPilotFinanceEntryResponse,
  UpdateDealPilotFinanceProjectBody,
  UpdateDealPilotFinanceProjectParams,
  UpdateDealPilotFinanceProjectResponse,
} from "@workspace/api-zod";
import { dealpilotWorkspace } from "../middlewares/dealpilot-workspace";

const router: IRouter = Router();
router.use(dealpilotWorkspace);

const workspaceIdOf = (res: Response) => res.locals.workspaceId as string;

function normalizeEntryDate(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
}

function isValidDate(value: Date | string | null): boolean {
  if (value === null) return true;
  const normalized = normalizeEntryDate(value);
  if (!normalized || !/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;
  const [year, month, day] = normalized.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  return date.getFullYear() === year && date.getMonth() === month! - 1 && date.getDate() === day;
}

function serializeProject(
  row: typeof dealpilotFinanceProjects.$inferSelect,
  clientNames: Map<string, string>,
  applicationTitles: Map<string, string>,
) {
  return {
    id: row.id,
    name: row.name,
    clientId: row.clientId,
    applicationId: row.applicationId,
    contractAmount: row.contractAmount,
    notes: row.notes,
    clientName: row.clientId ? clientNames.get(row.clientId) ?? null : null,
    applicationTitle: row.applicationId ? applicationTitles.get(row.applicationId) ?? null : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function projectResponse(
  row: typeof dealpilotFinanceProjects.$inferSelect,
  workspaceId: string,
) {
  const [clients, applications] = await Promise.all([
    db.select({ id: dealpilotClients.id, name: dealpilotClients.name })
      .from(dealpilotClients).where(eq(dealpilotClients.workspaceId, workspaceId)),
    db.select({ id: dealpilotApplications.id, title: dealpilotApplications.title })
      .from(dealpilotApplications).where(eq(dealpilotApplications.workspaceId, workspaceId)),
  ]);
  return CreateDealPilotFinanceProjectResponse.parse(serializeProject(
    row,
    new Map(clients.map((client) => [client.id, client.name])),
    new Map(applications.map((application) => [application.id, application.title])),
  ));
}

const notFound = (res: { status: (status: number) => { json: (body: unknown) => unknown } }, message: string) => {
  res.status(404).json({ error: message });
};

router.get("/dealpilot/finances", async (_req, res): Promise<void> => {
  const workspaceId = workspaceIdOf(res);
  const [projects, entries, goals, clients, applications] = await Promise.all([
    db.select().from(dealpilotFinanceProjects)
      .where(eq(dealpilotFinanceProjects.workspaceId, workspaceId))
      .orderBy(desc(dealpilotFinanceProjects.updatedAt), asc(dealpilotFinanceProjects.name)),
    db.select().from(dealpilotFinanceEntries)
      .where(eq(dealpilotFinanceEntries.workspaceId, workspaceId))
      .orderBy(desc(dealpilotFinanceEntries.entryDate), desc(dealpilotFinanceEntries.createdAt)),
    db.select().from(dealpilotFinanceGoals).where(eq(dealpilotFinanceGoals.workspaceId, workspaceId)).limit(1),
    db.select({ id: dealpilotClients.id, name: dealpilotClients.name })
      .from(dealpilotClients).where(eq(dealpilotClients.workspaceId, workspaceId)),
    db.select({ id: dealpilotApplications.id, title: dealpilotApplications.title })
      .from(dealpilotApplications).where(eq(dealpilotApplications.workspaceId, workspaceId)),
  ]);
  const clientNames = new Map(clients.map((client) => [client.id, client.name]));
  const applicationTitles = new Map(applications.map((application) => [application.id, application.title]));
  res.json(GetDealPilotFinancesResponse.parse({
    projects: projects.map((project) => serializeProject(project, clientNames, applicationTitles)),
    entries: entries.map((entry) => ({
      id: entry.id,
      projectId: entry.projectId,
      kind: entry.kind,
      amount: entry.amount,
      entryDate: entry.entryDate,
      description: entry.description,
      origin: entry.origin,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    })),
    goal: goals[0] ? {
      id: goals[0].id,
      targetAmount: goals[0].targetAmount,
      period: goals[0].period,
      updatedAt: goals[0].updatedAt,
    } : null,
  }));
});

router.put("/dealpilot/finances/goal", async (req, res): Promise<void> => {
  const parsed = SaveDealPilotFinanceGoalBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [goal] = await db.insert(dealpilotFinanceGoals).values({
    workspaceId: workspaceIdOf(res),
    targetAmount: parsed.data.targetAmount,
    period: parsed.data.period,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: dealpilotFinanceGoals.workspaceId,
    set: {
      targetAmount: parsed.data.targetAmount,
      period: parsed.data.period,
      updatedAt: new Date(),
    },
  }).returning();
  if (!goal) {
    res.status(500).json({ error: "Не удалось сохранить финансовую цель." });
    return;
  }
  res.json(SaveDealPilotFinanceGoalResponse.parse({
    id: goal.id,
    targetAmount: goal.targetAmount,
    period: goal.period,
    updatedAt: goal.updatedAt,
  }));
});

router.post("/dealpilot/finance-projects", async (req, res): Promise<void> => {
  const parsed = CreateDealPilotFinanceProjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!parsed.data.name.trim()) {
    res.status(400).json({ error: "Укажите название проекта." });
    return;
  }
  const workspaceId = workspaceIdOf(res);
  let application: typeof dealpilotApplications.$inferSelect | undefined;
  if (parsed.data.applicationId) {
    [application] = await db.select().from(dealpilotApplications).where(and(
      eq(dealpilotApplications.id, parsed.data.applicationId),
      eq(dealpilotApplications.workspaceId, workspaceId),
    ));
    if (!application) {
      res.status(400).json({ error: "Связанная заявка не найдена в этом рабочем пространстве." });
      return;
    }
    if (application.category !== "Фриланс-заказ") {
      res.status(400).json({ error: "В финансовый раздел можно связать только заявку категории «Фриланс-заказ»." });
      return;
    }
    const [existingProject] = await db.select({ id: dealpilotFinanceProjects.id })
      .from(dealpilotFinanceProjects).where(and(
        eq(dealpilotFinanceProjects.applicationId, application.id),
        eq(dealpilotFinanceProjects.workspaceId, workspaceId),
      ));
    if (existingProject) {
      res.status(409).json({ error: "Для этой заявки уже создан финансовый проект." });
      return;
    }
  }
  let clientId = parsed.data.clientId;
  if (clientId) {
    const [client] = await db.select({ id: dealpilotClients.id }).from(dealpilotClients).where(and(
      eq(dealpilotClients.id, clientId),
      eq(dealpilotClients.workspaceId, workspaceId),
    ));
    if (!client) {
      res.status(400).json({ error: "Связанный клиент не найден в этом рабочем пространстве." });
      return;
    }
  } else if (application) {
    const [linkedClient] = await db.select({ id: dealpilotClients.id }).from(dealpilotClients).where(and(
      eq(dealpilotClients.linkedApplicationId, application.id),
      eq(dealpilotClients.workspaceId, workspaceId),
    )).limit(1);
    clientId = linkedClient?.id ?? null;
  }
  try {
    const [project] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(dealpilotFinanceProjects).values({
        workspaceId,
        name: parsed.data.name.trim(),
        clientId,
        applicationId: parsed.data.applicationId,
        contractAmount: parsed.data.contractAmount ?? application?.orderAmount ?? null,
        notes: parsed.data.notes.trim(),
      }).returning();
      if (application?.paidAmount !== null && application?.paidAmount !== undefined && application.paidAmount > 0) {
        await tx.insert(dealpilotFinanceEntries).values({
          workspaceId,
          projectId: created!.id,
          kind: "income",
          amount: application.paidAmount,
          entryDate: null,
          description: "Сумма перенесена из поля «Получено» связанной заявки; дата поступления не указана.",
          origin: "application_import",
        });
      }
      return [created!];
    });
    res.status(201).json(await projectResponse(project!, workspaceId));
  } catch (error) {
    // Recheck the workspace-scoped unique application link to cover concurrent
    // creates even when the database driver wraps the constraint error.
    const [existingProject] = parsed.data.applicationId
      ? await db.select({ id: dealpilotFinanceProjects.id }).from(dealpilotFinanceProjects).where(and(
        eq(dealpilotFinanceProjects.applicationId, parsed.data.applicationId),
        eq(dealpilotFinanceProjects.workspaceId, workspaceId),
      ))
      : [];
    if (existingProject || (typeof error === "object" && error !== null && "code" in error && error.code === "23505")) {
      res.status(409).json({ error: "Для этой заявки уже создан финансовый проект." });
      return;
    }
    throw error;
  }
});

router.put("/dealpilot/finance-projects/:projectId", async (req, res): Promise<void> => {
  const params = UpdateDealPilotFinanceProjectParams.safeParse(req.params);
  const parsed = UpdateDealPilotFinanceProjectBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!parsed.data.name.trim()) {
    res.status(400).json({ error: "Укажите название проекта." });
    return;
  }
  const workspaceId = workspaceIdOf(res);
  const [project] = await db.update(dealpilotFinanceProjects).set({
    name: parsed.data.name.trim(),
    contractAmount: parsed.data.contractAmount,
    notes: parsed.data.notes.trim(),
    updatedAt: new Date(),
  }).where(and(
    eq(dealpilotFinanceProjects.id, params.data.projectId),
    eq(dealpilotFinanceProjects.workspaceId, workspaceId),
  )).returning();
  if (!project) {
    notFound(res, "Финансовый проект не найден.");
    return;
  }
  res.json(UpdateDealPilotFinanceProjectResponse.parse(
    await projectResponse(project, workspaceId),
  ));
});

router.delete("/dealpilot/finance-projects/:projectId", async (req, res): Promise<void> => {
  const params = DeleteDealPilotFinanceProjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db.delete(dealpilotFinanceProjects).where(and(
    eq(dealpilotFinanceProjects.id, params.data.projectId),
    eq(dealpilotFinanceProjects.workspaceId, workspaceIdOf(res)),
  )).returning({ id: dealpilotFinanceProjects.id });
  if (!deleted.length) {
    notFound(res, "Финансовый проект не найден.");
    return;
  }
  res.sendStatus(204);
});

router.post("/dealpilot/finance-projects/:projectId/entries", async (req, res): Promise<void> => {
  const params = CreateDealPilotFinanceEntryParams.safeParse(req.params);
  const parsed = CreateDealPilotFinanceEntryBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!isValidDate(parsed.data.entryDate)) {
    res.status(400).json({ error: "Проверьте дату операции." });
    return;
  }
  if (parsed.data.kind === "planned_income" && parsed.data.entryDate === null) {
    res.status(400).json({ error: "Для планового поступления укажите дату." });
    return;
  }
  const workspaceId = workspaceIdOf(res);
  const [project] = await db.select({ id: dealpilotFinanceProjects.id }).from(dealpilotFinanceProjects).where(and(
    eq(dealpilotFinanceProjects.id, params.data.projectId),
    eq(dealpilotFinanceProjects.workspaceId, workspaceId),
  ));
  if (!project) {
    notFound(res, "Финансовый проект не найден.");
    return;
  }
  const [entry] = await db.insert(dealpilotFinanceEntries).values({
    workspaceId,
    projectId: project.id,
    kind: parsed.data.kind,
    amount: parsed.data.amount,
    entryDate: normalizeEntryDate(parsed.data.entryDate),
    description: parsed.data.description.trim(),
    origin: "manual",
  }).returning();
  res.status(201).json(CreateDealPilotFinanceEntryResponse.parse({
    id: entry!.id,
    projectId: entry!.projectId,
    kind: entry!.kind,
    amount: entry!.amount,
    entryDate: entry!.entryDate,
    description: entry!.description,
    origin: entry!.origin,
    createdAt: entry!.createdAt,
    updatedAt: entry!.updatedAt,
  }));
});

router.put("/dealpilot/finance-projects/:projectId/entries/:entryId", async (req, res): Promise<void> => {
  const params = UpdateDealPilotFinanceEntryParams.safeParse(req.params);
  const parsed = UpdateDealPilotFinanceEntryBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!isValidDate(parsed.data.entryDate)) {
    res.status(400).json({ error: "Проверьте дату операции." });
    return;
  }
  if (parsed.data.kind === "planned_income" && parsed.data.entryDate === null) {
    res.status(400).json({ error: "Для планового поступления укажите дату." });
    return;
  }
  const workspaceId = workspaceIdOf(res);
  const [entry] = await db.update(dealpilotFinanceEntries).set({
    kind: parsed.data.kind,
    amount: parsed.data.amount,
    entryDate: normalizeEntryDate(parsed.data.entryDate),
    description: parsed.data.description.trim(),
    updatedAt: new Date(),
  }).where(and(
    eq(dealpilotFinanceEntries.id, params.data.entryId),
    eq(dealpilotFinanceEntries.projectId, params.data.projectId),
    eq(dealpilotFinanceEntries.workspaceId, workspaceId),
  )).returning();
  if (!entry) {
    notFound(res, "Финансовая операция не найдена.");
    return;
  }
  res.json(UpdateDealPilotFinanceEntryResponse.parse({
    id: entry.id,
    projectId: entry.projectId,
    kind: entry.kind,
    amount: entry.amount,
    entryDate: entry.entryDate,
    description: entry.description,
    origin: entry.origin,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  }));
});

router.delete("/dealpilot/finance-projects/:projectId/entries/:entryId", async (req, res): Promise<void> => {
  const params = DeleteDealPilotFinanceEntryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const deleted = await db.delete(dealpilotFinanceEntries).where(and(
    eq(dealpilotFinanceEntries.id, params.data.entryId),
    eq(dealpilotFinanceEntries.projectId, params.data.projectId),
    eq(dealpilotFinanceEntries.workspaceId, workspaceIdOf(res)),
  )).returning({ id: dealpilotFinanceEntries.id });
  if (!deleted.length) {
    notFound(res, "Финансовая операция не найдена.");
    return;
  }
  res.sendStatus(204);
});

export default router;
