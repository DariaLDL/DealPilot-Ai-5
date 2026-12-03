import { sql } from 'drizzle-orm';
import { pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const dealpilotOpportunityRiskChecklists = pgTable('dealpilot_opportunity_risk_checklists', {
  workspaceId: uuid('workspace_id').notNull(),
  opportunityId: text('opportunity_id').notNull(),
  checkedItemIds: text('checked_item_ids').array().notNull().default(sql`ARRAY[]::text[]`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.workspaceId, table.opportunityId] }),
]);

export type DealPilotOpportunityRiskChecklistRow = typeof dealpilotOpportunityRiskChecklists.$inferSelect;
