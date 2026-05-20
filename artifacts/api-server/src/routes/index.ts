import { Router, type IRouter } from "express";
import healthRouter from "./health";
import clientsRouter from "./clients";
import itemsRouter from "./items";
import deliveriesRouter from "./deliveries";
import receiptsRouter from "./receipts";
import dashboardRouter from "./dashboard";
import reportsRouter from "./reports";

const router: IRouter = Router();

router.use(healthRouter);
router.use(clientsRouter);
router.use(itemsRouter);
router.use(deliveriesRouter);
router.use(receiptsRouter);
router.use(dashboardRouter);
router.use(reportsRouter);

export default router;
