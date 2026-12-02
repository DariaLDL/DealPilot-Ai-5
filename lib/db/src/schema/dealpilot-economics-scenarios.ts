import { numeric, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const dealpilotEconomicsScenarios = pgTable('dealpilot_economics_scenarios', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull(),
  opportunityId: text('opportunity_id').notNull(),
  discountPercent: numeric('discount_percent', { precision: 5, scale: 2, mode: 'number' }).notNull(),
  minimumSalesMarginPercent: numeric('minimum_sales_margin_percent', { precision: 5, scale: 2, mode: 'number' }),
  initialPrice: numeric('initial_price', { precision: 15, scale: 2, mode: 'number' }).notNull(),
  productCost: numeric('product_cost', { precision: 15, scale: 2, mode: 'number' }).notNull(),
  logistics: numeric('logistics', { precision: 15, scale: 2, mode: 'number' }).notNull(),
  installation: numeric('installation', { precision: 15, scale: 2, mode: 'number' }).notNull(),
  bankGuarantee: numeric('bank_guarantee', { precision: 15, scale: 2, mode: 'number' }).notNull(),
  otherCosts: numeric('other_costs', { precision: 15, scale: 2, mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type DealPilotEconomicsScenarioRow = typeof dealpilotEconomicsScenarios.$inferSelect;
