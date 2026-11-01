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
import rolesRouter from "./roles";
import deliveryOperationsRouter from "./delivery-operations";
import reconciliationRouter from "./reconciliation";
import exceptionsRouter from "./exceptions";
import customerPortalRouter from "./customer-portal";
import driverWorkspaceRouter from "./driver-workspace";
import { userHasPermission, type AccessAction, type AccessModule } from "../lib/access-control";

const router: IRouter = Router();

// Public — no auth required
router.use(authRouter);
router.use(healthRouter);
router.use(customerPortalRouter);

// Auth guard
router.use((req: Request, res: Response, next: NextFunction): void => {
  if (req.isAuthenticated()) {
    next();
    return;
  }
  res.status(401).json({ error: "غير مصرح" });
});

router.use(async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const path = req.path.replace(/\/+$/, "") || "/";
  const method = req.method.toUpperCase();
  let requirement: { module: AccessModule; action: AccessAction } | null = null;

  if (path.startsWith("/admin")) {
    if (req.user?.role !== "admin") {
      res.status(403).json({ error: "Only administrators can manage roles and accounts" });
      return;
    }
    requirement = { module: "roles", action: "manage" };
  } else if (path.startsWith("/reconciliation")) {
    const isImport = path.includes("/imports");
    const isConfirm = path.includes("/confirm") || path.includes("/dismiss");
    requirement = {
      module: "reconciliation",
      action: method === "GET" ? "view" : isImport ? "import" : isConfirm ? "reconcile" : "reconcile",
    };
  } else if (path.startsWith("/dashboard")) {
    requirement = { module: "dashboard", action: "view" };
  } else if (path.startsWith("/exceptions")) {
    requirement = { module: "deliveries", action: method === "GET" ? "view" : "edit" };
  } else if (path.startsWith("/customer-shipment-requests")) {
    requirement = { module: "deliveries", action: method === "GET" ? "view" : "edit" };
  } else if (path.startsWith("/driver")) {
    const isStaffAssignmentRoute = path === "/driver/assignments" || path === "/driver/eligible-users";
    if (isStaffAssignmentRoute) {
      requirement = { module: "deliveries", action: "manage" };
    } else if (req.user?.role === "driver" || req.user?.role === "admin") {
      requirement = null;
    } else {
      res.status(403).json({ error: "The driver portal is available to driver accounts and administrators" });
      return;
    }
  } else if (path.startsWith("/deliveries")) {
    const isConditionReview = path.includes("/condition");
    const isDeliveryRecord = path.includes("/milestones") || path.includes("/proof");
    requirement = {
      module: "deliveries",
      action: method === "GET"
        ? "view"
        : isConditionReview
          ? "approve"
          : method === "POST"
            ? isDeliveryRecord ? "edit" : "create"
            : method === "DELETE"
              ? "delete"
              : "edit",
    };
    if (isConditionReview && req.user?.role !== "admin") {
      res.status(403).json({ error: "Only administrators can approve return conditions" });
      return;
    }
  } else if (path.startsWith("/receipts")) {
    const action: AccessAction = path.endsWith("/mark-paid")
      ? "mark_paid"
      : path.includes("/refunds")
        ? "refund"
        : method === "GET"
          ? "view"
          : "issue";
    requirement = { module: "receipts", action };
  } else if (path.startsWith("/clients")) {
    requirement = {
      module: "clients",
      action: method === "GET" ? "view" : method === "POST" ? "create" : method === "DELETE" ? "delete" : "edit",
    };
  } else if (path.startsWith("/items") || path.startsWith("/item-categories")) {
    requirement = {
      module: "inventory",
      action: method === "GET" ? "view" : method === "POST" ? "create" : method === "DELETE" ? "delete" : "edit",
    };
  } else if (path.startsWith("/reports")) {
    requirement = { module: "reports", action: "view" };
  } else if (path.startsWith("/audit")) {
    if (req.user?.role !== "admin") {
      res.status(403).json({ error: "Audit history is available to administrators only" });
      return;
    }
    requirement = { module: "audit", action: "view" };
  }

  if (!requirement || !req.user) {
    next();
    return;
  }
  if (!(await userHasPermission(req.user.id, req.user.role, requirement.module, requirement.action))) {
    res.status(403).json({ error: "You do not have permission to perform this action" });
    return;
  }
  next();
});

// Protected routes
router.use(rolesRouter);
router.use(driverWorkspaceRouter);
router.use(deliveryOperationsRouter);
router.use(reconciliationRouter);
router.use(exceptionsRouter);
router.use(clientsRouter);
router.use(itemsRouter);
router.use(deliveriesRouter);
router.use(receiptsRouter);
router.use(dashboardRouter);
router.use(reportsRouter);
router.use(auditRouter);

export default router;
