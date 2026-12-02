import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";

const router: IRouter = Router();
router.get("/healthz", async (_req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
});
export default router;
