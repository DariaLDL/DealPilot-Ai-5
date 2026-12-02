import { date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const dealpilotCalendarTasks = pgTable("dealpilot_calendar_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  taskType: text("task_type").notNull().default("personal"),
  clientName: text("client_name").notNull().default(""),
  status: text("status").notNull().default("Запланировано"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("dealpilot_calendar_tasks_workspace_due_date_idx").on(table.workspaceId, table.dueDate),
]);

export type DealPilotCalendarTask = typeof dealpilotCalendarTasks.$inferSelect;
