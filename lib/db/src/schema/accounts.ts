import { pgTable, text, uuid, timestamp, index } from "drizzle-orm/pg-core";

export const accounts = pgTable("dealpilot_accounts", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  name: text("name").notNull(),
});

// Only a SHA-256 digest is stored; the random session token stays in an HttpOnly cookie.
export const accountSessions = pgTable(
  "dealpilot_account_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("account_sessions_expiry_idx").on(table.expiresAt)],
);
