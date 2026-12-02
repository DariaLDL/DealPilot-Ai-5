import authRouter, { requireAccount } from "./auth";
import assistantRouter from "./assistant";
import { Router, type IRouter } from "express";
import healthRouter from "./health";
import dealpilotRouter from "./dealpilot";
import importedProcurementsRouter from "./imported-procurements";
import supplierComparisonRouter from "./supplier-comparison";
import calendarRouter from "./calendar";
import clientsRouter from "./clients";
import clientAiSalesRouter from "./client-ai-sales";
import financesRouter from "./finances";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(requireAccount);
router.use(assistantRouter);
router.use(dealpilotRouter);
router.use(importedProcurementsRouter);
router.use(supplierComparisonRouter);
router.use(calendarRouter);
router.use(clientsRouter);
router.use(clientAiSalesRouter);
router.use(financesRouter);

export default router;
