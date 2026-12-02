import { numeric, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const dealpilotFinancialAssessments = pgTable('dealpilot_financial_assessments', {
  workspaceId: uuid('workspace_id').notNull(),
  opportunityId: text('opportunity_id').notNull(),
  scenarioType: text('scenario_type').notNull(),
  plannedPrice: numeric('planned_price', { precision: 15, scale: 2, mode: 'number' }),
  executionCost: numeric('execution_cost', { precision: 15, scale: 2, mode: 'number' }),
  logistics: numeric('logistics', { precision: 15, scale: 2, mode: 'number' }),
  otherCosts: numeric('other_costs', { precision: 15, scale: 2, mode: 'number' }),
  bidSecurity: numeric('bid_security', { precision: 15, scale: 2, mode: 'number' }),
  contractSecurity: numeric('contract_security', { precision: 15, scale: 2, mode: 'number' }),
  bankGuaranteeCost: numeric('bank_guarantee_cost', { precision: 15, scale: 2, mode: 'number' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.workspaceId, table.opportunityId, table.scenarioType] }),
]);

export type DealPilotFinancialAssessmentRow = typeof dealpilotFinancialAssessments.$inferSelect;
