import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { logger } from "../lib/logger";

const router: IRouter = Router();
router.get("/healthz", async (_req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  try {
    // Validate the auth schema as well as the connection, without reading any rows.
    await pool.query(`
      SELECT a.id, a.email, a.password, a.name,
             s.token_hash, s.account_id, s.expires_at
      FROM dealpilot_accounts a, dealpilot_account_sessions s
      LIMIT 0
    `);
    res.json({ status: "ok", service: "dealpilot-api", auth: "bearer-v1" });
  } catch (error) {
    const pgCode = (error as { code?: string } | null)?.code;
    const code = ["42P01", "42703", "3F000"].includes(pgCode || "")
      ? "AUTH_SCHEMA_UNAVAILABLE"
      : "DATABASE_UNAVAILABLE";
    // Do not log the error object: it may include a connection string or SQL data.
    logger.warn({ code }, "API health check failed");
    res.status(503).json({ status: "unavailable", code });
  }
});
export default router;
