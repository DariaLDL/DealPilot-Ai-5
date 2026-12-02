import { sql } from "drizzle-orm";
import { date, jsonb, numeric, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const dealpilotApplications = pgTable("dealpilot_applications", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  organization: text("organization").notNull(),
  link: text("link").notNull().default(""),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull().default("Найдено"),
  sentDate: date("sent_date", { mode: "string" }),
  lastContactDate: date("last_contact_date", { mode: "string" }),
  deadlineDate: date("deadline_date", { mode: "string" }),
  nextActionText: text("next_action_text").notNull().default(""),
  nextActionDate: date("next_action_date", { mode: "string" }),
  reminderSnoozedUntil: date("reminder_snoozed_until", { mode: "string" }),
  reminderCompletedDate: date("reminder_completed_date", { mode: "string" }),
  orderAmount: numeric("order_amount", { precision: 14, scale: 2, mode: "number" }),
  paidAmount: numeric("paid_amount", { precision: 14, scale: 2, mode: "number" }),
  responseDate: date("response_date", { mode: "string" }),
  responseResult: text("response_result"),
  completionDate: date("completion_date", { mode: "string" }),
  comment: text("comment").notNull().default(""),
  procurementNumber: text("procurement_number"),
  procurementAmount: numeric("procurement_amount", { precision: 14, scale: 2, mode: "number" }),
  procurementCurrency: text("procurement_currency"),
  procurementDeadline: date("procurement_deadline", { mode: "string" }),
  linkedProcurementSource: text("linked_procurement_source"),
  linkedProcurementId: text("linked_procurement_id"),
  preparationChecklist: jsonb("preparation_checklist").$type<Array<{
    id: string;
    text: string;
    completed: boolean;
    comment: string;
  }>>().notNull().default([]),
  participationDecision: text("participation_decision"),
  participationReason: text("participation_reason").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("dealpilot_applications_procurement_link_unique")
    .on(table.workspaceId, table.linkedProcurementSource, table.linkedProcurementId)
    .where(sql`${table.linkedProcurementSource} IS NOT NULL AND ${table.linkedProcurementId} IS NOT NULL`),
]);

export type DealPilotApplication = typeof dealpilotApplications.$inferSelect;
