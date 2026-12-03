import { pgTable, uuid, text, boolean, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';

export const procurementImportLog = pgTable('dealpilot_procurement_import_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull(),
  fileName: text('file_name').notNull(),
  isTest: boolean('is_test').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  report: jsonb('report').notNull(),
});
export const insertProcurementImportLogSchema = createInsertSchema(procurementImportLog).omit({ id: true, receivedAt: true });
