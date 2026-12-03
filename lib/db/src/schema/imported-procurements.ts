import { pgTable, uuid, text, numeric, date, boolean, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';

export const importedProcurements = pgTable('dealpilot_imported_procurements', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull(),
  title: text('title').notNull(),
  buyer: text('buyer').notNull(),
  region: text('region').notNull(),
  price: numeric('price', { precision: 18, scale: 2, mode: 'number' }),
  currency: text('currency').notNull().default('RUB'),
  receivedAt: timestamp('received_at', { withTimezone: true }),
  publicationDate: date('publication_date', { mode: 'string' }),
  platform: text('platform').notNull().default(''),
  deadline: date('deadline', { mode: 'string' }).notNull(),
  procurementNumber: text('procurement_number').notNull(),
  sourceUrl: text('source_url').notNull(),
  sourceKey: text('source_key').notNull(),
  description: text('description').notNull(),
  industry: text('industry').notNull(),
  isTest: boolean('is_test').notNull().default(false),
  favorite: boolean('favorite').notNull().default(false),
  status: text('status').notNull().default('Новая'),
  favoritePriority: text('favorite_priority').notNull().default('Средний'),
  favoriteComment: text('favorite_comment').notNull().default(''),
  favoriteWorkStatus: text('favorite_work_status').notNull().default('Изучаю'),
  importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('dealpilot_imported_source_number_unique').on(table.workspaceId, table.sourceKey, table.procurementNumber),
]);

export const insertImportedProcurementSchema = createInsertSchema(importedProcurements).omit({ id: true, importedAt: true });
export type ImportedProcurementRow = typeof importedProcurements.$inferSelect;
