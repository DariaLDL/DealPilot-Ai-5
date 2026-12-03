import { numeric, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const dealpilotOpportunityEconomics = pgTable('dealpilot_opportunity_economics', {
  workspaceId: uuid('workspace_id').notNull(),
  opportunityId: text('opportunity_id').notNull(),
  initialPrice: numeric('initial_price', { precision: 15, scale: 2, mode: 'number' }),
  plannedDiscountPercent: numeric('planned_discount_percent', { precision: 5, scale: 2, mode: 'number' }).notNull().default(0),
  productCost: numeric('product_cost', { precision: 15, scale: 2, mode: 'number' }),
  logistics: numeric('logistics', { precision: 15, scale: 2, mode: 'number' }),
  installation: numeric('installation', { precision: 15, scale: 2, mode: 'number' }),
  bankGuarantee: numeric('bank_guarantee', { precision: 15, scale: 2, mode: 'number' }),
  otherCosts: numeric('other_costs', { precision: 15, scale: 2, mode: 'number' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.workspaceId, table.opportunityId] }),
]);

export type DealPilotOpportunityEconomicsRow = typeof dealpilotOpportunityEconomics.$inferSelect;
