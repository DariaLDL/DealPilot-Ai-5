import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";
import { date, index, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { dealpilotApplications } from "./dealpilot-applications";

export const dealPilotClientStages = [
  "Новый",
  "Написали",
  "Ответил",
  "Переговоры",
  "Договор",
  "Оплата",
  "Завершено",
] as const;

export const dealPilotClientActivityTypes = ["сообщение", "комментарий", "этап", "ai_text"] as const;

export const dealpilotClients = pgTable("dealpilot_clients", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  name: text("name").notNull(),
  contact: text("contact").notNull().default(""),
  telegram: text("telegram").notNull().default(""),
  email: text("email").notNull().default(""),
  service: text("service").notNull().default(""),
  budget: numeric("budget", { precision: 14, scale: 2, mode: "number" }),
  inquiryDate: date("inquiry_date", { mode: "string" }).notNull().default(sql`CURRENT_DATE`),
  stage: text("stage").notNull().default("Новый"),
  lastContactDate: date("last_contact_date", { mode: "string" }),
  nextContactDate: date("next_contact_date", { mode: "string" }),
  reminderSnoozedUntil: date("reminder_snoozed_until", { mode: "string" }),
  reminderCompletedDate: date("reminder_completed_date", { mode: "string" }),
  linkedApplicationId: uuid("linked_application_id").references(() => dealpilotApplications.id, { onDelete: "set null" }),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("dealpilot_clients_workspace_stage_idx").on(table.workspaceId, table.stage),
  index("dealpilot_clients_workspace_contact_idx").on(table.workspaceId, table.nextContactDate),
]);

export const dealpilotClientActivities = pgTable("dealpilot_client_activities", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  clientId: uuid("client_id").notNull().references(() => dealpilotClients.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  content: text("content").notNull(),
  fromStage: text("from_stage"),
  toStage: text("to_stage"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("dealpilot_client_activities_workspace_client_idx").on(table.workspaceId, table.clientId, table.createdAt),
]);

export const dealpilotClientAttachments = pgTable("dealpilot_client_attachments", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  clientId: uuid("client_id").notNull().references(() => dealpilotClients.id, { onDelete: "cascade" }),
  activityId: uuid("activity_id").references(() => dealpilotClientActivities.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  objectPath: text("object_path").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: numeric("size_bytes", { precision: 14, scale: 0, mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("dealpilot_client_attachments_workspace_client_idx").on(table.workspaceId, table.clientId),
]);

export const insertDealPilotClientSchema = createInsertSchema(dealpilotClients).omit({
  id: true,
  workspaceId: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertDealPilotClient = z.infer<typeof insertDealPilotClientSchema>;
export type DealPilotClient = typeof dealpilotClients.$inferSelect;
export type DealPilotClientActivity = typeof dealpilotClientActivities.$inferSelect;
export type DealPilotClientAttachment = typeof dealpilotClientAttachments.$inferSelect;
