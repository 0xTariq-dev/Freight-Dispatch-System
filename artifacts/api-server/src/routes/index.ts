import {
  Router,
  type IRouter,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import clientsRouter from "./clients";
import itemsRouter from "./items";
import deliveriesRouter from "./deliveries";
import receiptsRouter from "./receipts";
import dashboardRouter from "./dashboard";
import reportsRouter from "./reports";
import auditRouter from "./audit";

const router: IRouter = Router();

// Public — no auth required
router.use(authRouter);
router.use(healthRouter);

// Auth guard
router.use((req: Request, res: Response, next: NextFunction): void => {
  if (req.isAuthenticated()) {
    next();
    return;
  }
  res.status(401).json({ error: "غير مصرح" });
});

// Protected routes
router.use(clientsRouter);
router.use(itemsRouter);
router.use(deliveriesRouter);
router.use(receiptsRouter);
router.use(dashboardRouter);
router.use(reportsRouter);
router.use(auditRouter);

export default router;
