import { and, asc, eq, inArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  dealpilotSupplierComparisonProjects,
  dealpilotSupplierComparisonSuppliers,
} from "@workspace/db";
import {
  CreateSupplierComparisonProjectBody,
  CreateSupplierComparisonProjectResponse,
  CreateSupplierComparisonSupplierBody,
  CreateSupplierComparisonSupplierParams,
  CreateSupplierComparisonSupplierResponse,
  DeleteSupplierComparisonProjectParams,
  DeleteSupplierComparisonProjectResponse,
  DeleteSupplierComparisonSupplierParams,
  GetSupplierComparisonProjectsResponse,
  UpdateSupplierComparisonProjectBody,
  UpdateSupplierComparisonProjectParams,
  UpdateSupplierComparisonProjectResponse,
  UpdateSupplierComparisonSupplierBody,
  UpdateSupplierComparisonSupplierParams,
  UpdateSupplierComparisonSupplierResponse,
} from "@workspace/api-zod";
import { dealpilotWorkspace } from "../middlewares/dealpilot-workspace";

const router: IRouter = Router();
router.use(dealpilotWorkspace);

const serializeSupplier = (row: typeof dealpilotSupplierComparisonSuppliers.$inferSelect) => ({
  ...row,
  unitPrice: row.unitPrice === null ? null : Number(row.unitPrice),
  deliveryCost: row.deliveryCost === null ? null : Number(row.deliveryCost),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const serializeProject = (
  row: typeof dealpilotSupplierComparisonProjects.$inferSelect,
  suppliers: (typeof dealpilotSupplierComparisonSuppliers.$inferSelect)[],
) => ({
  ...row,
  suppliers: suppliers.map(serializeSupplier),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const projectExists = async (projectId: string, workspaceId: string) => {
  const [project] = await db.select({ id: dealpilotSupplierComparisonProjects.id })
    .from(dealpilotSupplierComparisonProjects)
    .where(and(
      eq(dealpilotSupplierComparisonProjects.id, projectId),
      eq(dealpilotSupplierComparisonProjects.workspaceId, workspaceId),
    ));
  return Boolean(project);
};

const validateProjectText = (input: { title: string; subject: string; notes: string }) => {
  if (!input.title.trim()) return "Укажите название проекта.";
  return null;
};

const validateSupplierInput = (input: {
  name: string;
  email: string;
  website: string;
  unitPrice: number | null;
  minimumOrderQuantity: number | null;
  deliveryCost: number | null;
  deliveryDays: number | null;
}) => {
  if (!input.name.trim()) return "Укажите название поставщика.";
  if (input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return "Проверьте адрес электронной почты.";
  }
  if (input.website.trim()) {
    try {
      const url = new URL(input.website);
      if (url.protocol !== "http:" && url.protocol !== "https:") return "Ссылка должна использовать http или https.";
    } catch {
      return "Укажите корректную ссылку поставщика.";
    }
  }
  for (const [value, label] of [
    [input.unitPrice, "цена за единицу"],
    [input.deliveryCost, "стоимость доставки"],
  ] as const) {
    if (value !== null) {
      const precision = Math.abs(value * 100 - Math.round(value * 100));
      if (!Number.isFinite(value) || value < 0 || value > 999999999999.99
        || precision > Number.EPSILON * Math.max(1, Math.abs(value * 100))) {
        return `Проверьте поле «${label}»: используйте сумму в рублях с точностью до копеек.`;
      }
    }
  }
  if (input.minimumOrderQuantity !== null
    && (!Number.isInteger(input.minimumOrderQuantity) || input.minimumOrderQuantity < 1 || input.minimumOrderQuantity > 1_000_000_000)) {
    return "Минимальный объём заказа должен быть целым числом от 1 до 1 000 000 000.";
  }
  if (input.deliveryDays !== null
    && (!Number.isInteger(input.deliveryDays) || input.deliveryDays < 0 || input.deliveryDays > 3650)) {
    return "Срок доставки должен быть целым числом от 0 до 3650 дней.";
  }
  return null;
};

router.get("/dealpilot/supplier-comparison/projects", async (_req, res): Promise<void> => {
  const workspaceId = res.locals.workspaceId as string;
  const projects = await db.select().from(dealpilotSupplierComparisonProjects)
    .where(eq(dealpilotSupplierComparisonProjects.workspaceId, workspaceId))
    .orderBy(asc(dealpilotSupplierComparisonProjects.updatedAt));
  const suppliers = projects.length
    ? await db.select().from(dealpilotSupplierComparisonSuppliers)
      .where(and(
        eq(dealpilotSupplierComparisonSuppliers.workspaceId, workspaceId),
        inArray(dealpilotSupplierComparisonSuppliers.projectId, projects.map((project) => project.id)),
      ))
      .orderBy(asc(dealpilotSupplierComparisonSuppliers.createdAt))
    : [];
  const byProject = new Map<string, typeof suppliers>();
  for (const supplier of suppliers) {
    const current = byProject.get(supplier.projectId) ?? [];
    current.push(supplier);
    byProject.set(supplier.projectId, current);
  }
  res.json(GetSupplierComparisonProjectsResponse.parse({
    projects: projects.map((project) => serializeProject(project, byProject.get(project.id) ?? [])),
  }));
});

router.post("/dealpilot/supplier-comparison/projects", async (req, res): Promise<void> => {
  const parsed = CreateSupplierComparisonProjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const validationError = validateProjectText(parsed.data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const [created] = await db.insert(dealpilotSupplierComparisonProjects).values({
    ...parsed.data,
    title: parsed.data.title.trim(),
    subject: parsed.data.subject.trim(),
    notes: parsed.data.notes.trim(),
    workspaceId: res.locals.workspaceId as string,
    updatedAt: new Date(),
  }).returning();
  res.status(201).json(CreateSupplierComparisonProjectResponse.parse(serializeProject(created!, [])));
});

router.put("/dealpilot/supplier-comparison/projects/:projectId", async (req, res): Promise<void> => {
  const params = UpdateSupplierComparisonProjectParams.safeParse(req.params);
  const parsed = UpdateSupplierComparisonProjectBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Проверьте идентификатор и данные проекта." });
    return;
  }
  const validationError = validateProjectText(parsed.data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const workspaceId = res.locals.workspaceId as string;
  const [updated] = await db.update(dealpilotSupplierComparisonProjects)
    .set({ ...parsed.data, title: parsed.data.title.trim(), subject: parsed.data.subject.trim(), notes: parsed.data.notes.trim(), updatedAt: new Date() })
    .where(and(
      eq(dealpilotSupplierComparisonProjects.id, params.data.projectId),
      eq(dealpilotSupplierComparisonProjects.workspaceId, workspaceId),
    ))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Проект сравнения не найден в этом рабочем пространстве." });
    return;
  }
  const suppliers = await db.select().from(dealpilotSupplierComparisonSuppliers)
    .where(and(
      eq(dealpilotSupplierComparisonSuppliers.projectId, updated.id),
      eq(dealpilotSupplierComparisonSuppliers.workspaceId, workspaceId),
    ))
    .orderBy(asc(dealpilotSupplierComparisonSuppliers.createdAt));
  res.json(UpdateSupplierComparisonProjectResponse.parse(serializeProject(updated, suppliers)));
});

router.delete("/dealpilot/supplier-comparison/projects/:projectId", async (req, res): Promise<void> => {
  const params = DeleteSupplierComparisonProjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(dealpilotSupplierComparisonProjects)
    .where(and(
      eq(dealpilotSupplierComparisonProjects.id, params.data.projectId),
      eq(dealpilotSupplierComparisonProjects.workspaceId, res.locals.workspaceId as string),
    ))
    .returning({ id: dealpilotSupplierComparisonProjects.id });
  if (!deleted) {
    res.status(404).json({ error: "Проект сравнения не найден в этом рабочем пространстве." });
    return;
  }
  res.status(204).send(DeleteSupplierComparisonProjectResponse.parse(undefined));
});

router.post("/dealpilot/supplier-comparison/projects/:projectId/suppliers", async (req, res): Promise<void> => {
  const params = CreateSupplierComparisonSupplierParams.safeParse(req.params);
  const parsed = CreateSupplierComparisonSupplierBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Проверьте идентификатор проекта и данные поставщика." });
    return;
  }
  const validationError = validateSupplierInput(parsed.data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const workspaceId = res.locals.workspaceId as string;
  if (!await projectExists(params.data.projectId, workspaceId)) {
    res.status(404).json({ error: "Проект сравнения не найден в этом рабочем пространстве." });
    return;
  }
  const [created] = await db.insert(dealpilotSupplierComparisonSuppliers).values({
    ...parsed.data,
    name: parsed.data.name.trim(),
    contactName: parsed.data.contactName.trim(),
    phone: parsed.data.phone.trim(),
    email: parsed.data.email.trim(),
    website: parsed.data.website.trim(),
    paymentTerms: parsed.data.paymentTerms.trim(),
    comments: parsed.data.comments.trim(),
    risks: parsed.data.risks.trim(),
    workspaceId,
    projectId: params.data.projectId,
    updatedAt: new Date(),
  }).returning();
  res.status(201).json(CreateSupplierComparisonSupplierResponse.parse(serializeSupplier(created!)));
});

router.put("/dealpilot/supplier-comparison/projects/:projectId/suppliers/:supplierId", async (req, res): Promise<void> => {
  const params = UpdateSupplierComparisonSupplierParams.safeParse(req.params);
  const parsed = UpdateSupplierComparisonSupplierBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Проверьте идентификаторы и данные поставщика." });
    return;
  }
  const validationError = validateSupplierInput(parsed.data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const [updated] = await db.update(dealpilotSupplierComparisonSuppliers)
    .set({
      ...parsed.data,
      name: parsed.data.name.trim(),
      contactName: parsed.data.contactName.trim(),
      phone: parsed.data.phone.trim(),
      email: parsed.data.email.trim(),
      website: parsed.data.website.trim(),
      paymentTerms: parsed.data.paymentTerms.trim(),
      comments: parsed.data.comments.trim(),
      risks: parsed.data.risks.trim(),
      updatedAt: new Date(),
    })
    .where(and(
      eq(dealpilotSupplierComparisonSuppliers.id, params.data.supplierId),
      eq(dealpilotSupplierComparisonSuppliers.projectId, params.data.projectId),
      eq(dealpilotSupplierComparisonSuppliers.workspaceId, res.locals.workspaceId as string),
    ))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Поставщик не найден в этом проекте." });
    return;
  }
  res.json(UpdateSupplierComparisonSupplierResponse.parse(serializeSupplier(updated)));
});

router.delete("/dealpilot/supplier-comparison/projects/:projectId/suppliers/:supplierId", async (req, res): Promise<void> => {
  const params = DeleteSupplierComparisonSupplierParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(dealpilotSupplierComparisonSuppliers)
    .where(and(
      eq(dealpilotSupplierComparisonSuppliers.id, params.data.supplierId),
      eq(dealpilotSupplierComparisonSuppliers.projectId, params.data.projectId),
      eq(dealpilotSupplierComparisonSuppliers.workspaceId, res.locals.workspaceId as string),
    ))
    .returning({ id: dealpilotSupplierComparisonSuppliers.id });
  if (!deleted) {
    res.status(404).json({ error: "Поставщик не найден в этом проекте." });
    return;
  }
  res.status(204).send();
});

export default router;
