import { integer, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const dealpilotSupplierComparisonProjects = pgTable("dealpilot_supplier_comparison_projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  title: text("title").notNull(),
  subject: text("subject").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const dealpilotSupplierComparisonSuppliers = pgTable("dealpilot_supplier_comparison_suppliers", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull(),
  projectId: uuid("project_id").notNull().references(() => dealpilotSupplierComparisonProjects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  contactName: text("contact_name").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  website: text("website").notNull().default(""),
  unitPrice: numeric("unit_price", { precision: 14, scale: 2, mode: "number" }),
  minimumOrderQuantity: integer("minimum_order_quantity"),
  deliveryCost: numeric("delivery_cost", { precision: 14, scale: 2, mode: "number" }),
  deliveryDays: integer("delivery_days"),
  paymentType: text("payment_type").notNull().default("custom"),
  paymentTerms: text("payment_terms").notNull().default(""),
  comments: text("comments").notNull().default(""),
  risks: text("risks").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type DealPilotSupplierComparisonProject = typeof dealpilotSupplierComparisonProjects.$inferSelect;
export type DealPilotSupplierComparisonSupplier = typeof dealpilotSupplierComparisonSuppliers.$inferSelect;
