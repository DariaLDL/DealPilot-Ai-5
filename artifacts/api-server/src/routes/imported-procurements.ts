import { evaluateProcurementQuality } from "../lib/procurement-quality";
import { and, desc, eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  db,
  importedProcurements,
  procurementImportLog,
  type ImportedProcurementRow,
} from "@workspace/db";
import {
  GetImportedProcurementsResponse,
  ImportProcurementsCsvBody,
  ImportProcurementsCsvResponse,
  UpdateImportedProcurementStateBody,
  UpdateImportedProcurementStateParams,
  UpdateImportedProcurementStateResponse,
  GetProcurementImportLogsResponse,
} from "@workspace/api-zod";
import {
  parseProcurementCsv,
  inspectProcurementSource,
} from "@workspace/api-zod/csv";
import { dealpilotWorkspace } from "../middlewares/dealpilot-workspace";

const router: IRouter = Router();
router.use(dealpilotWorkspace);
router.post("/dealpilot/procurements/quality", (req, res) => {
  const body = req.body;

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Некорректные данные" });
    return;
  }

  const { title, buyer, price, deadline, sourceUrl } = body;

  if (
    [title, buyer, deadline, sourceUrl].some(
      (value) => value != null && typeof value !== "string",
    ) ||
    (price != null && typeof price !== "string" && typeof price !== "number")
  ) {
    res.status(400).json({ error: "Некорректный тип поля" });
    return;
  }

  const result = evaluateProcurementQuality({
    title,
    buyer,
    price,
    deadline,
    sourceUrl,
  });

  res.json(result);
});
const serialize = (record: ImportedProcurementRow) => ({
  ...record,
  importedAt: record.importedAt.toISOString(),
  receivedAt: record.receivedAt?.toISOString() ?? null,
  verificationStatus: "unverified",
  sourceCheck: inspectProcurementSource(
    record.sourceUrl,
    record.procurementNumber,
  ),
});

router.get("/dealpilot/imported/logs", async (_req, res) => {
  const logs = await db
    .select()
    .from(procurementImportLog)
    .where(
      eq(procurementImportLog.workspaceId, res.locals.workspaceId as string),
    )
    .orderBy(desc(procurementImportLog.receivedAt))
    .limit(100);
  res.json(
    GetProcurementImportLogsResponse.parse({
      logs: logs.map((log) => ({
        ...log,
        receivedAt: log.receivedAt.toISOString(),
      })),
    }),
  );
});

router.get("/dealpilot/imported", async (_req, res) => {
  const workspaceId = res.locals.workspaceId as string;
  const records = await db
    .select()
    .from(importedProcurements)
    .where(eq(importedProcurements.workspaceId, workspaceId))
    .orderBy(desc(importedProcurements.importedAt));
  res.json(
    GetImportedProcurementsResponse.parse({
      opportunities: records.map(serialize),
    }),
  );
});

router.post("/dealpilot/imported/import", async (req, res) => {
  const body = ImportProcurementsCsvBody.safeParse(req.body);
  if (!body.success) {
    res
      .status(400)
      .json({
        error:
          "Некорректный запрос импорта: нужен CSV и признак тестовых данных.",
      });
    return;
  }
  const workspaceId = res.locals.workspaceId as string;
  const receivedAt = new Date();
  const log = {
    workspaceId,
    isTest: body.data.isTest,
    fileName: body.data.fileName ?? "CSV без имени",
    receivedAt,
  };
  const preview = parseProcurementCsv(body.data.csv, {
    isTest: body.data.isTest,
    defaultIndustry: body.data.defaultIndustry,
  });
  if (preview.issues.some((issue) => issue.kind === "error")) {
    const report = ImportProcurementsCsvResponse.parse({
      imported: 0,
      updated: 0,
      duplicates: preview.duplicates,
      totalRows: preview.totalRows,
      issues: preview.issues,
    });
    await db.insert(procurementImportLog).values({ ...log, report });
    res.json(report);
    return;
  }
  const report = await db.transaction(async (tx) => {
    // Serialize imports per workspace, so update counts and provenance checks
    // remain correct even when two tabs submit the same file concurrently.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${workspaceId}))`,
    );
    const existing = await tx
      .select({
        sourceKey: importedProcurements.sourceKey,
        procurementNumber: importedProcurements.procurementNumber,
        isTest: importedProcurements.isTest,
      })
      .from(importedProcurements)
      .where(eq(importedProcurements.workspaceId, workspaceId));
    const known = new Map(
      existing.map((row) => [
        `${row.sourceKey}\0${row.procurementNumber}`,
        row,
      ]),
    );
    const conflicts = preview.rows.filter((row) => {
      const old = known.get(`${row.sourceKey}\0${row.procurementNumber}`);
      return old && old.isTest !== body.data.isTest;
    });
    if (conflicts.length) {
      const report = {
        imported: 0,
        updated: 0,
        duplicates: preview.duplicates,
        totalRows: preview.totalRows,
        issues: [
          ...preview.issues,
          ...conflicts.map((row) => ({
            row: row.row,
            field: "источник данных",
            kind: "error" as const,
            message:
              "Номер и источник уже сохранены с другим признаком тестовых данных. Изменять происхождение записи импортом нельзя; файл не сохранён.",
          })),
        ],
      };
      await tx.insert(procurementImportLog).values({ ...log, report });
      return report;
    }
    if (preview.rows.length)
      await tx
        .insert(importedProcurements)
        .values(
          preview.rows.map(({ row: _row, ...record }) => ({
            ...record,
            workspaceId,
            receivedAt,
            isTest: body.data.isTest,
          })),
        )
        .onConflictDoUpdate({
          target: [
            importedProcurements.workspaceId,
            importedProcurements.sourceKey,
            importedProcurements.procurementNumber,
          ],
          // Never overwrite IDs, saved favorite workflow metadata, provenance or first import time.
          set: {
            title: sql`excluded.title`,
            buyer: sql`excluded.buyer`,
            region: sql`excluded.region`,
            price: sql`excluded.price`,
            deadline: sql`excluded.deadline`,
            sourceUrl: sql`excluded.source_url`,
            currency: sql`excluded.currency`,
            receivedAt: sql`excluded.received_at`,
            description: sql`excluded.description`,
            industry: sql`excluded.industry`,
            platform: sql`coalesce(nullif(excluded.platform, ''), ${importedProcurements.platform})`,
            publicationDate: sql`coalesce(excluded.publication_date, ${importedProcurements.publicationDate})`,
          },
        });
    const updated = preview.rows.filter((row) =>
      known.has(`${row.sourceKey}\0${row.procurementNumber}`),
    ).length;
    const report = {
      imported: preview.rows.length - updated,
      updated,
      duplicates: preview.duplicates,
      totalRows: preview.totalRows,
      issues: preview.issues,
    };
    await tx.insert(procurementImportLog).values({ ...log, report });
    return report;
  });
  res.json(ImportProcurementsCsvResponse.parse(report));
});

router.put("/dealpilot/imported/:id/state", async (req, res) => {
  const params = UpdateImportedProcurementStateParams.safeParse(req.params);
  const body = UpdateImportedProcurementStateBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Некорректный идентификатор или статус." });
    return;
  }
  const [saved] = await db
    .update(importedProcurements)
    .set(body.data)
    .where(
      and(
        eq(importedProcurements.id, params.data.id),
        eq(importedProcurements.workspaceId, res.locals.workspaceId as string),
      ),
    )
    .returning();
  if (!saved) {
    res
      .status(404)
      .json({ error: "Запись не найдена в этом рабочем пространстве." });
    return;
  }
  res.json(UpdateImportedProcurementStateResponse.parse(serialize(saved)));
});

export default router;