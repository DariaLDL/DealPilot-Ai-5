import { and, desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  dealpilotClientActivities,
  dealpilotClients,
} from "@workspace/db";
import {
  CreateDealPilotClientAIAssistBody,
  CreateDealPilotClientAIAssistParams,
  CreateDealPilotClientAIAssistResponse,
  type DealPilotClientAIAssistMode,
} from "@workspace/api-zod";
import { dealpilotWorkspace } from "../middlewares/dealpilot-workspace";
import { buildAiSalesMessages, parseAiSalesResult } from "../lib/ai-sales";

const router: IRouter = Router();
router.use(dealpilotWorkspace);

const requestTimesByWorkspace = new Map<string, number[]>();
const AI_REQUESTS_PER_MINUTE = 8;

function canGenerate(workspaceId: string): boolean {
  const now = Date.now();
  const recent = (requestTimesByWorkspace.get(workspaceId) ?? []).filter((time) => now - time < 60_000);
  if (recent.length >= AI_REQUESTS_PER_MINUTE) {
    requestTimesByWorkspace.set(workspaceId, recent);
    return false;
  }
  recent.push(now);
  requestTimesByWorkspace.set(workspaceId, recent);
  return true;
}

router.post("/dealpilot/clients/:clientId/ai-assist", async (req, res): Promise<void> => {
  const params = CreateDealPilotClientAIAssistParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateDealPilotClientAIAssistBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.mode === "analyze_reply" && !parsed.data.clientReply.trim()) {
    res.status(400).json({ error: "Введите ответ клиента для анализа." });
    return;
  }
  if (!process.env.AI_INTEGRATIONS_OPENAI_API_KEY && !process.env.OPENAI_API_KEY) {
    res.status(503).json({
      error: "AI-продажи не настроены. Укажите серверный OPENAI_API_KEY и перезапустите API-сервер.",
    });
    return;
  }
  const workspaceId = res.locals.workspaceId as string;
  if (!canGenerate(workspaceId)) {
    res.status(429).json({ error: "Достигнут лимит AI-запросов: подождите минуту и повторите." });
    return;
  }
  const [client] = await db.select({
    id: dealpilotClients.id,
    name: dealpilotClients.name,
    service: dealpilotClients.service,
    budget: dealpilotClients.budget,
    inquiryDate: dealpilotClients.inquiryDate,
    stage: dealpilotClients.stage,
    lastContactDate: dealpilotClients.lastContactDate,
    nextContactDate: dealpilotClients.nextContactDate,
    notes: dealpilotClients.notes,
  }).from(dealpilotClients).where(and(
    eq(dealpilotClients.id, params.data.clientId),
    eq(dealpilotClients.workspaceId, workspaceId),
  ));
  if (!client) {
    res.status(404).json({ error: "Клиент не найден в этом рабочем пространстве." });
    return;
  }
  const activities = await db.select({
    type: dealpilotClientActivities.type,
    content: dealpilotClientActivities.content,
    createdAt: dealpilotClientActivities.createdAt,
  }).from(dealpilotClientActivities).where(and(
    eq(dealpilotClientActivities.workspaceId, workspaceId),
    eq(dealpilotClientActivities.clientId, client.id),
  )).orderBy(desc(dealpilotClientActivities.createdAt)).limit(12);

  try {
    // Import only after checking the integration configuration so the app can
    // return a helpful 503 instead of crashing on a missing provider setup.
    const { openai } = await import("@workspace/integrations-openai-ai-server");
    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      max_completion_tokens: 8192,
      response_format: { type: "json_object" },
      messages: buildAiSalesMessages(parsed.data.mode, client, activities, {
        clientReply: parsed.data.clientReply,
        daysWithoutReply: parsed.data.daysWithoutReply,
        additionalContext: parsed.data.additionalContext,
      }),
    });
    const content = completion.choices[0]?.message.content;
    if (!content) {
      res.status(502).json({ error: "AI не вернул текст. Повторите запрос." });
      return;
    }
    const decoded = parseAiSalesResult(content);
    if (!decoded) {
      res.status(502).json({ error: "AI вернул ответ в неподдерживаемом формате. Повторите запрос." });
      return;
    }
    const result = CreateDealPilotClientAIAssistResponse.parse({
      ...decoded,
      mode: parsed.data.mode,
    });
    req.log.info({ clientId: client.id, mode: parsed.data.mode }, "Generated DealPilot client sales assist");
    res.json(result);
  } catch (error) {
    req.log.error({
      clientId: params.data.clientId,
      mode: parsed.data.mode,
      errorName: error instanceof Error ? error.name : "Error",
    }, "DealPilot AI sales request failed");
    res.status(502).json({
      error: "Не удалось получить ответ AI. Проверьте доступность интеграции и повторите запрос.",
    });
  }
});

export default router;
