import {
  boolean,
  bigint,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const dealpilotCompanyProfiles = pgTable("dealpilot_company_profiles", {
  workspaceId: uuid("workspace_id").primaryKey(),
  companyName: text("company_name").notNull(),
  industry: text("industry").notNull(),
  homeRegion: text("home_region").notNull(),
  productsServices: text("products_services").notNull().default(""),
  keywords: text("keywords").notNull().default(""),
  targetRegions: text("target_regions").array().notNull().default([]),
  minBudgetRub: bigint("min_budget_rub", { mode: "number" }).notNull().default(0),
  maxBudgetRub: bigint("max_budget_rub", { mode: "number" }).notNull().default(0),
  exclusionKeywords: text("exclusion_keywords").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const dealpilotOpportunityStates = pgTable(
  "dealpilot_opportunity_states",
  {
    workspaceId: uuid("workspace_id").notNull(),
    opportunityId: text("opportunity_id").notNull(),
    favorite: boolean("favorite").notNull().default(false),
    status: text("status").notNull().default("Новая"),
    favoritePriority: text("favorite_priority").notNull().default("Средний"),
    favoriteComment: text("favorite_comment").notNull().default(""),
    favoriteWorkStatus: text("favorite_work_status")
      .notNull()
      .default("Изучаю"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.workspaceId, table.opportunityId],
    }),
  ],
);
