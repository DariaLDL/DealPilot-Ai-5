import { and, asc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  dealpilotCompanyProfiles,
  dealpilotEconomicsScenarios,
  dealpilotOpportunityRiskChecklists,
  dealpilotOpportunityEconomics,
  dealpilotOpportunityStates,
  dealpilotFinancialAssessments,
  dealpilotApplications,
} from "@workspace/db";
import {
  CreateDealPilotApplicationBody,
  CreateDealPilotApplicationResponse,
  DeleteDealPilotApplicationParams,
  GetDealPilotApplicationsResponse,
  UpdateDealPilotApplicationBody,
  UpdateDealPilotApplicationParams,
  UpdateDealPilotApplicationResponse,
  GetDealPilotFinancialAssessmentParams,
  GetDealPilotFinancialAssessmentResponse,
  GetDealPilotFinancialAssessmentsResponse,
  GetDealPilotEconomicsScenariosParams,
  GetDealPilotEconomicsScenariosResponse,
  GetDealPilotOpportunityRiskChecklistParams,
  GetDealPilotOpportunityRiskChecklistResponse,
  GetDealPilotOpportunityEconomicsResponse,
  SaveDealPilotEconomicsScenarioBody,
  SaveDealPilotEconomicsScenarioParams,
  SaveDealPilotEconomicsScenarioResponse,
  SaveDealPilotOpportunityRiskChecklistBody,
  SaveDealPilotOpportunityRiskChecklistParams,
  SaveDealPilotOpportunityRiskChecklistResponse,
  GetDealPilotWorkspaceResponse,
  SaveDealPilotOpportunityEconomicsBody,
  SaveDealPilotOpportunityEconomicsParams,
  SaveDealPilotOpportunityEconomicsResponse,
  SaveDealPilotFinancialAssessmentBody,
  SaveDealPilotFinancialAssessmentParams,
  SaveDealPilotFinancialAssessmentResponse,
  SaveDealPilotProfileBody,
  SaveDealPilotProfileResponse,
  UpdateDealPilotOpportunityBody,
  UpdateDealPilotOpportunityParams,
  UpdateDealPilotOpportunityResponse,
} from "@workspace/api-zod";
import { dealpilotWorkspace } from "../middlewares/dealpilot-workspace";

const router: IRouter = Router();

router.use(dealpilotWorkspace);

const serializeApplication = (row: typeof dealpilotApplications.$inferSelect) => ({
  ...row,
  addedAt: row.addedAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const validateApplicationInput = (input: {
  title: string;
  link: string;
  sentDate: Date | null;
  lastContactDate: Date | null;
  deadlineDate: Date | null;
  nextActionDate: Date | null;
  reminderSnoozedUntil: Date | null;
  reminderCompletedDate: Date | null;
  responseDate: Date | null;
  completionDate: Date | null;
  procurementDeadline: Date | null;
  orderAmount: number | null;
  paidAmount: number | null;
  procurementAmount: number | null;
  linkedProcurementSource: "demo" | "imported" | null;
  linkedProcurementId: string | null;
}): string | null => {
  if (!input.title.trim()) return "Укажите название заявки.";
  if (input.link.trim()) {
    try {
      const url = new URL(input.link);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return "Ссылка должна использовать http или https.";
      }
    } catch {
      return "Укажите корректную ссылку.";
    }
  }
  const dates: Array<[Date | null, string]> = [
    [input.sentDate, "отправки"],
    [input.lastContactDate, "последнего контакта"],
    [input.deadlineDate, "срока подачи"],
    [input.nextActionDate, "следующего действия"],
    [input.reminderSnoozedUntil, "переноса напоминания"],
    [input.reminderCompletedDate, "выполнения напоминания"],
    [input.responseDate, "получения ответа"],
    [input.completionDate, "завершения"],
    [input.procurementDeadline, "подачи заявок"],
  ];
  for (const [value, label] of dates) {
    if (value && Number.isNaN(value.getTime())) return `Укажите корректную дату ${label}.`;
  }
  const amounts: Array<[number | null, string]> = [
    [input.orderAmount, "сумму заказа"],
    [input.paidAmount, "сумму полученной оплаты"],
    [input.procurementAmount, "цену закупки"],
  ];
  for (const [value, label] of amounts) {
    const hasExtraPrecision = value !== null && Math.abs(value * 100 - Math.round(value * 100)) > Number.EPSILON * Math.max(1, Math.abs(value * 100));
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 999999999999.99 || hasExtraPrecision)) {
      return `Проверьте ${label}: укажите неотрицательное число до 999 999 999 999,99 ₽ с точностью до копеек.`;
    }
  }
  const hasLinkedSource = input.linkedProcurementSource !== null;
  const hasLinkedId = input.linkedProcurementId !== null;
  if (hasLinkedSource !== hasLinkedId) {
    return "Для связи с закупкой нужны одновременно источник и идентификатор.";
  }
  return null;
};

const calendarDate = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;

router.get("/dealpilot/applications", async (_req, res): Promise<void> => {
  const rows = await db.select().from(dealpilotApplications)
    .where(eq(dealpilotApplications.workspaceId, res.locals.workspaceId as string))
    .orderBy(asc(dealpilotApplications.addedAt));
  res.json(GetDealPilotApplicationsResponse.parse({
    applications: rows.map(serializeApplication),
  }));
});

router.post("/dealpilot/applications", async (req, res): Promise<void> => {
  const parsed = CreateDealPilotApplicationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const validationError = validateApplicationInput(parsed.data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const [saved] = await db.insert(dealpilotApplications).values({
    ...parsed.data,
    sentDate: calendarDate(parsed.data.sentDate),
    lastContactDate: calendarDate(parsed.data.lastContactDate),
    deadlineDate: calendarDate(parsed.data.deadlineDate),
    nextActionDate: calendarDate(parsed.data.nextActionDate),
    reminderSnoozedUntil: calendarDate(parsed.data.reminderSnoozedUntil),
    reminderCompletedDate: calendarDate(parsed.data.reminderCompletedDate),
    responseDate: calendarDate(parsed.data.responseDate),
    completionDate: calendarDate(parsed.data.completionDate),
    procurementDeadline: calendarDate(parsed.data.procurementDeadline),
    title: parsed.data.title.trim(),
    organization: parsed.data.organization.trim(),
    link: parsed.data.link.trim(),
    comment: parsed.data.comment.trim(),
    workspaceId: res.locals.workspaceId as string,
    updatedAt: new Date(),
  }).onConflictDoNothing().returning();
  if (!saved) {
    const [existing] = parsed.data.linkedProcurementSource && parsed.data.linkedProcurementId
      ? await db.select({ id: dealpilotApplications.id }).from(dealpilotApplications).where(and(
        eq(dealpilotApplications.workspaceId, res.locals.workspaceId as string),
        eq(dealpilotApplications.linkedProcurementSource, parsed.data.linkedProcurementSource),
        eq(dealpilotApplications.linkedProcurementId, parsed.data.linkedProcurementId),
      )).limit(1)
      : [];
    res.status(409).json({
      error: "Для этой закупки уже создана заявка.",
      ...(existing ? { applicationId: existing.id } : {}),
    });
    return;
  }
  res.status(201).json(CreateDealPilotApplicationResponse.parse(serializeApplication(saved!)));
});

router.put("/dealpilot/applications/:id", async (req, res): Promise<void> => {
  const params = UpdateDealPilotApplicationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateDealPilotApplicationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const validationError = validateApplicationInput(parsed.data);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const [saved] = await db.update(dealpilotApplications).set({
    ...parsed.data,
    sentDate: calendarDate(parsed.data.sentDate),
    lastContactDate: calendarDate(parsed.data.lastContactDate),
    deadlineDate: calendarDate(parsed.data.deadlineDate),
    nextActionDate: calendarDate(parsed.data.nextActionDate),
    reminderSnoozedUntil: calendarDate(parsed.data.reminderSnoozedUntil),
    reminderCompletedDate: calendarDate(parsed.data.reminderCompletedDate),
    responseDate: calendarDate(parsed.data.responseDate),
    completionDate: calendarDate(parsed.data.completionDate),
    procurementDeadline: calendarDate(parsed.data.procurementDeadline),
    title: parsed.data.title.trim(),
    organization: parsed.data.organization.trim(),
    link: parsed.data.link.trim(),
    comment: parsed.data.comment.trim(),
    updatedAt: new Date(),
  }).where(and(
    eq(dealpilotApplications.id, params.data.id),
    eq(dealpilotApplications.workspaceId, res.locals.workspaceId as string),
  )).returning();
  if (!saved) {
    res.status(404).json({ error: "Заявка не найдена в этом рабочем пространстве." });
    return;
  }
  res.json(UpdateDealPilotApplicationResponse.parse(serializeApplication(saved)));
});

router.delete("/dealpilot/applications/:id", async (req, res): Promise<void> => {
  const params = DeleteDealPilotApplicationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(dealpilotApplications).where(and(
    eq(dealpilotApplications.id, params.data.id),
    eq(dealpilotApplications.workspaceId, res.locals.workspaceId as string),
  )).returning({ id: dealpilotApplications.id });
  if (!deleted) {
    res.status(404).json({ error: "Заявка не найдена в этом рабочем пространстве." });
    return;
  }
  res.sendStatus(204);
});

const serializeEconomics = (row: typeof dealpilotOpportunityEconomics.$inferSelect) => ({
  ...row,
  initialPrice: row.initialPrice === null ? null : Number(row.initialPrice),
  productCost: row.productCost === null ? null : Number(row.productCost),
  logistics: row.logistics === null ? null : Number(row.logistics),
  installation: row.installation === null ? null : Number(row.installation),
  bankGuarantee: row.bankGuarantee === null ? null : Number(row.bankGuarantee),
  otherCosts: row.otherCosts === null ? null : Number(row.otherCosts),
  plannedDiscountPercent: Number(row.plannedDiscountPercent),
  updatedAt: row.updatedAt.toISOString(),
});

const serializeEconomicsScenario = (row: typeof dealpilotEconomicsScenarios.$inferSelect) => ({
  ...row,
  discountPercent: Number(row.discountPercent),
  minimumSalesMarginPercent: row.minimumSalesMarginPercent === null ? null : Number(row.minimumSalesMarginPercent),
  initialPrice: Number(row.initialPrice),
  productCost: Number(row.productCost),
  logistics: Number(row.logistics),
  installation: Number(row.installation),
  bankGuarantee: Number(row.bankGuarantee),
  otherCosts: Number(row.otherCosts),
  createdAt: row.createdAt.toISOString(),
});

const serializeFinancialAssessment = (row: typeof dealpilotFinancialAssessments.$inferSelect) => ({
  ...row,
  plannedPrice: row.plannedPrice === null ? null : Number(row.plannedPrice),
  executionCost: row.executionCost === null ? null : Number(row.executionCost),
  logistics: row.logistics === null ? null : Number(row.logistics),
  otherCosts: row.otherCosts === null ? null : Number(row.otherCosts),
  bidSecurity: row.bidSecurity === null ? null : Number(row.bidSecurity),
  contractSecurity: row.contractSecurity === null ? null : Number(row.contractSecurity),
  bankGuaranteeCost: row.bankGuaranteeCost === null ? null : Number(row.bankGuaranteeCost),
  updatedAt: row.updatedAt.toISOString(),
});

router.get("/dealpilot/financial-assessments", async (_req, res): Promise<void> => {
  const rows = await db.select().from(dealpilotFinancialAssessments)
    .where(eq(dealpilotFinancialAssessments.workspaceId, res.locals.workspaceId as string))
    .orderBy(asc(dealpilotFinancialAssessments.opportunityId), asc(dealpilotFinancialAssessments.scenarioType));
  res.json(GetDealPilotFinancialAssessmentsResponse.parse({
    scenarios: rows.map(serializeFinancialAssessment),
  }));
});

router.get("/dealpilot/opportunities/:opportunityId/financial-assessment", async (req, res): Promise<void> => {
  const params = GetDealPilotFinancialAssessmentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Некорректный идентификатор закупки." });
    return;
  }
  const rows = await db.select().from(dealpilotFinancialAssessments)
    .where(and(
      eq(dealpilotFinancialAssessments.workspaceId, res.locals.workspaceId as string),
      eq(dealpilotFinancialAssessments.opportunityId, params.data.opportunityId),
    ))
    .orderBy(asc(dealpilotFinancialAssessments.scenarioType));
  res.json(GetDealPilotFinancialAssessmentResponse.parse({
    opportunityId: params.data.opportunityId,
    scenarios: rows.map(serializeFinancialAssessment),
  }));
});

router.put("/dealpilot/opportunities/:opportunityId/financial-assessment", async (req, res): Promise<void> => {
  const params = SaveDealPilotFinancialAssessmentParams.safeParse(req.params);
  const parsed = SaveDealPilotFinancialAssessmentBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Некорректный идентификатор закупки или финансовые параметры." });
    return;
  }
  const expectedTypes = ["base", "optimistic", "pessimistic"] as const;
  const scenarioTypes = parsed.data.scenarios.map((scenario) => scenario.scenarioType);
  if (scenarioTypes.length !== expectedTypes.length
    || new Set(scenarioTypes).size !== expectedTypes.length
    || expectedTypes.some((scenarioType) => !scenarioTypes.includes(scenarioType))) {
    res.status(400).json({ error: "Нужно передать ровно базовый, оптимистичный и пессимистичный сценарии." });
    return;
  }

  const workspaceId = res.locals.workspaceId as string;
  const opportunityId = params.data.opportunityId;
  const updatedAt = new Date();
  await db.transaction(async (tx) => {
    for (const scenario of parsed.data.scenarios) {
      await tx.insert(dealpilotFinancialAssessments)
        .values({ ...scenario, workspaceId, opportunityId, updatedAt })
        .onConflictDoUpdate({
          target: [
            dealpilotFinancialAssessments.workspaceId,
            dealpilotFinancialAssessments.opportunityId,
            dealpilotFinancialAssessments.scenarioType,
          ],
          set: {
            plannedPrice: scenario.plannedPrice,
            executionCost: scenario.executionCost,
            logistics: scenario.logistics,
            otherCosts: scenario.otherCosts,
            bidSecurity: scenario.bidSecurity,
            contractSecurity: scenario.contractSecurity,
            bankGuaranteeCost: scenario.bankGuaranteeCost,
            updatedAt,
          },
        });
    }
  });
  const rows = await db.select().from(dealpilotFinancialAssessments)
    .where(and(
      eq(dealpilotFinancialAssessments.workspaceId, workspaceId),
      eq(dealpilotFinancialAssessments.opportunityId, opportunityId),
    ))
    .orderBy(asc(dealpilotFinancialAssessments.scenarioType));
  res.json(GetDealPilotFinancialAssessmentResponse.parse({
    opportunityId,
    scenarios: rows.map(serializeFinancialAssessment),
  }));
});

router.get("/dealpilot/opportunities/economics", async (_req, res): Promise<void> => {
  const workspaceId = res.locals.workspaceId as string;
  const rows = await db.select().from(dealpilotOpportunityEconomics)
    .where(eq(dealpilotOpportunityEconomics.workspaceId, workspaceId));
  res.json(GetDealPilotOpportunityEconomicsResponse.parse({
    economics: rows.map(serializeEconomics),
  }));
});

router.get("/dealpilot/opportunities/:opportunityId/economics-scenarios", async (req, res): Promise<void> => {
  const params = GetDealPilotEconomicsScenariosParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Некорректный идентификатор закупки." });
    return;
  }
  const rows = await db.select().from(dealpilotEconomicsScenarios)
    .where(and(
      eq(dealpilotEconomicsScenarios.workspaceId, res.locals.workspaceId as string),
      eq(dealpilotEconomicsScenarios.opportunityId, params.data.opportunityId),
    ))
    .orderBy(asc(dealpilotEconomicsScenarios.createdAt));
  res.json(GetDealPilotEconomicsScenariosResponse.parse({
    scenarios: rows.map(serializeEconomicsScenario),
  }));
});

router.post("/dealpilot/opportunities/:opportunityId/economics-scenarios", async (req, res): Promise<void> => {
  const params = SaveDealPilotEconomicsScenarioParams.safeParse(req.params);
  const parsed = SaveDealPilotEconomicsScenarioBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Некорректный идентификатор закупки или параметры сценария." });
    return;
  }
  const workspaceId = res.locals.workspaceId as string;
  const [base] = await db.select().from(dealpilotOpportunityEconomics)
    .where(and(
      eq(dealpilotOpportunityEconomics.workspaceId, workspaceId),
      eq(dealpilotOpportunityEconomics.opportunityId, params.data.opportunityId),
    ));
  const costs = base && [base.productCost, base.logistics, base.installation, base.bankGuarantee, base.otherCosts];
  if (!base || base.initialPrice === null || base.initialPrice <= 0 || !costs || costs.some((value) => value === null)) {
    res.status(409).json({ error: "Сначала сохраните цену больше нуля и все расходы в разделе «Экономика закупки»." });
    return;
  }
  const [saved] = await db.insert(dealpilotEconomicsScenarios)
    .values({
      workspaceId,
      opportunityId: params.data.opportunityId,
      discountPercent: parsed.data.discountPercent,
      minimumSalesMarginPercent: parsed.data.minimumSalesMarginPercent,
      initialPrice: base.initialPrice,
      productCost: base.productCost!,
      logistics: base.logistics!,
      installation: base.installation!,
      bankGuarantee: base.bankGuarantee!,
      otherCosts: base.otherCosts!,
    })
    .returning();
  res.status(201).json(SaveDealPilotEconomicsScenarioResponse.parse(serializeEconomicsScenario(saved!)));
});

router.get("/dealpilot/opportunities/:opportunityId/risk-checklist", async (req, res): Promise<void> => {
  const params = GetDealPilotOpportunityRiskChecklistParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Некорректный идентификатор закупки." });
    return;
  }
  const [saved] = await db.select().from(dealpilotOpportunityRiskChecklists)
    .where(and(
      eq(dealpilotOpportunityRiskChecklists.workspaceId, res.locals.workspaceId as string),
      eq(dealpilotOpportunityRiskChecklists.opportunityId, params.data.opportunityId),
    ));
  res.json(GetDealPilotOpportunityRiskChecklistResponse.parse({
    opportunityId: params.data.opportunityId,
    checkedItemIds: saved?.checkedItemIds ?? [],
    updatedAt: saved?.updatedAt.toISOString() ?? null,
  }));
});

router.put("/dealpilot/opportunities/:opportunityId/risk-checklist", async (req, res): Promise<void> => {
  const params = SaveDealPilotOpportunityRiskChecklistParams.safeParse(req.params);
  const parsed = SaveDealPilotOpportunityRiskChecklistBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Некорректный идентификатор закупки или пункт чек-листа." });
    return;
  }
  const [saved] = await db.insert(dealpilotOpportunityRiskChecklists)
    .values({
      workspaceId: res.locals.workspaceId as string,
      opportunityId: params.data.opportunityId,
      checkedItemIds: [...new Set(parsed.data.checkedItemIds)],
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [dealpilotOpportunityRiskChecklists.workspaceId, dealpilotOpportunityRiskChecklists.opportunityId],
      set: {
        checkedItemIds: [...new Set(parsed.data.checkedItemIds)],
        updatedAt: new Date(),
      },
    })
    .returning();
  res.json(SaveDealPilotOpportunityRiskChecklistResponse.parse({
    opportunityId: saved!.opportunityId,
    checkedItemIds: saved!.checkedItemIds,
    updatedAt: saved!.updatedAt.toISOString(),
  }));
});

router.put("/dealpilot/opportunities/:opportunityId/economics", async (req, res): Promise<void> => {
  const params = SaveDealPilotOpportunityEconomicsParams.safeParse(req.params);
  const parsed = SaveDealPilotOpportunityEconomicsBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Некорректный идентификатор закупки или значения экономики." });
    return;
  }
  const workspaceId = res.locals.workspaceId as string;
  const [saved] = await db.insert(dealpilotOpportunityEconomics)
    .values({
      workspaceId,
      opportunityId: params.data.opportunityId,
      ...parsed.data,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [dealpilotOpportunityEconomics.workspaceId, dealpilotOpportunityEconomics.opportunityId],
      set: { ...parsed.data, updatedAt: new Date() },
    })
    .returning();
  res.json(SaveDealPilotOpportunityEconomicsResponse.parse(serializeEconomics(saved!)));
});

router.get("/dealpilot/workspace", async (_req, res): Promise<void> => {
  const workspaceId = res.locals.workspaceId as string;
  const [profile] = await db
    .select()
    .from(dealpilotCompanyProfiles)
    .where(eq(dealpilotCompanyProfiles.workspaceId, workspaceId));
  const states = await db
    .select()
    .from(dealpilotOpportunityStates)
    .where(eq(dealpilotOpportunityStates.workspaceId, workspaceId));

  const response = GetDealPilotWorkspaceResponse.parse({
    profile: profile
      ? { ...profile, updatedAt: profile.updatedAt.toISOString() }
      : null,
    states: states.map((state) => ({
      ...state,
      updatedAt: state.updatedAt.toISOString(),
    })),
  });

  res.json(response);
});

router.put("/dealpilot/profile", async (req, res): Promise<void> => {
  const parsed = SaveDealPilotProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.minBudgetRub > parsed.data.maxBudgetRub) {
    res.status(400).json({ error: "Минимальный бюджет не может превышать максимальный" });
    return;
  }
  if (!parsed.data.companyName.trim() || !parsed.data.industry.trim()) {
    res.status(400).json({ error: "Укажите название компании и отрасль" });
    return;
  }

  const workspaceId = res.locals.workspaceId as string;
  const [saved] = await db
    .insert(dealpilotCompanyProfiles)
    .values({ ...parsed.data, workspaceId, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: dealpilotCompanyProfiles.workspaceId,
      set: { ...parsed.data, updatedAt: new Date() },
    })
    .returning();

  const response = SaveDealPilotProfileResponse.parse({
    ...saved,
    updatedAt: saved.updatedAt.toISOString(),
  });
  res.json(response);
});

router.put(
  "/dealpilot/opportunities/:opportunityId",
  async (req, res): Promise<void> => {
    const params = UpdateDealPilotOpportunityParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const parsed = UpdateDealPilotOpportunityBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const workspaceId = res.locals.workspaceId as string;
    const [saved] = await db
      .insert(dealpilotOpportunityStates)
      .values({
        workspaceId,
        opportunityId: params.data.opportunityId,
        ...parsed.data,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          dealpilotOpportunityStates.workspaceId,
          dealpilotOpportunityStates.opportunityId,
        ],
        set: { ...parsed.data, updatedAt: new Date() },
      })
      .returning();

    const response = UpdateDealPilotOpportunityResponse.parse({
      ...saved,
      updatedAt: saved.updatedAt.toISOString(),
    });
    res.json(response);
  },
);

export default router;
