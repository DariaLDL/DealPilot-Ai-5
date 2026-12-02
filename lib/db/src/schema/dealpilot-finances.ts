import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import {
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { dealpilotApplications } from "./dealpilot-applications";
import { dealpilotClients } from "./dealpilot-clients";

export const dealPilotFinanceEntryKinds = [
  "planned_income",
  "income",
  "expense",
  "commission",
] as const;

export const dealPilotFinanceGoalPeriods = ["week", "month", "year"] as const;

export const dealpilotFinanceProjects = pgTable("dealpilot_finance_projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  name: text("name").notNull(),
  clientId: uuid("client_id").references(() => dealpilotClients.id, { onDelete: "set null" }),
  applicationId: uuid("application_id").references(() => dealpilotApplications.id, { onDelete: "set null" }),
  contractAmount: numeric("contract_amount", { precision: 14, scale: 2, mode: "number" }),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("dealpilot_finance_projects_workspace_idx").on(table.workspaceId, table.updatedAt),
  index("dealpilot_finance_projects_client_idx").on(table.workspaceId, table.clientId),
  uniqueIndex("dealpilot_finance_projects_application_unique").on(table.workspaceId, table.applicationId),
]);

export const dealpilotFinanceEntries = pgTable("dealpilot_finance_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  projectId: uuid("project_id").notNull().references(() => dealpilotFinanceProjects.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
  entryDate: date("entry_date", { mode: "string" }),
  description: text("description").notNull().default(""),
  origin: text("origin").notNull().default("manual"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("dealpilot_finance_entries_workspace_project_date_idx").on(table.workspaceId, table.projectId, table.entryDate),
]);

export const dealpilotFinanceGoals = pgTable("dealpilot_finance_goals", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  targetAmount: numeric("target_amount", { precision: 14, scale: 2, mode: "number" }).notNull(),
  period: text("period").notNull().default("month"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("dealpilot_finance_goals_workspace_unique").on(table.workspaceId),
]);

export const insertDealPilotFinanceProjectSchema = createInsertSchema(dealpilotFinanceProjects).omit({
  id: true,
  workspaceId: true,
  createdAt: true,
  updatedAt: true,
});
export const insertDealPilotFinanceEntrySchema = createInsertSchema(dealpilotFinanceEntries).omit({
  id: true,
  workspaceId: true,
  createdAt: true,
  updatedAt: true,
});
export const insertDealPilotFinanceGoalSchema = createInsertSchema(dealpilotFinanceGoals).omit({
  id: true,
  workspaceId: true,
  updatedAt: true,
});

export type InsertDealPilotFinanceProject = z.infer<typeof insertDealPilotFinanceProjectSchema>;
export type DealPilotFinanceProject = typeof dealpilotFinanceProjects.$inferSelect;
export type InsertDealPilotFinanceEntry = z.infer<typeof insertDealPilotFinanceEntrySchema>;
export type DealPilotFinanceEntry = typeof dealpilotFinanceEntries.$inferSelect;
export type InsertDealPilotFinanceGoal = z.infer<typeof insertDealPilotFinanceGoalSchema>;
export type DealPilotFinanceGoal = typeof dealpilotFinanceGoals.$inferSelect;
