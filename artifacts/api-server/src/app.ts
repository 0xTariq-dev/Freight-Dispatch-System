import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import cookieParser from "cookie-parser";
import { authMiddleware } from "./middlewares/authMiddleware";
import router from "./routes";
import { logger } from "./lib/logger";
import { getPortalHost, getTrustedOrigin, isTrustedWebOrigin } from "./lib/auth-redirects";

const app: Express = express();

app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin) {
      callback(null, false);
      return;
    }
    callback(null, isTrustedWebOrigin(origin) ? origin : false);
  },
}));
app.use((req, res, next) => {
  const hasUnsafeMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase());
  const origin = req.get("Origin");
  if (req.path.startsWith("/api/") && hasUnsafeMethod && origin && !isTrustedWebOrigin(origin)) {
    res.status(403).json({ error: "Untrusted request origin" });
    return;
  }
  next();
});
app.use("/api", (req, res, next) => {
  let portal: ReturnType<typeof getPortalHost>;
  try {
    portal = getPortalHost(new URL(getTrustedOrigin(req.headers)).hostname);
  } catch {
    next();
    return;
  }
  const path = req.path.replace(/\/+$/, "") || "/";
  const isAuth = path === "/login" || path === "/callback" || path === "/logout"
    || path.startsWith("/auth/") || path.startsWith("/mobile-auth/");
  const isDriverAssignment = path === "/driver/assignments" || path === "/driver/eligible-users";
  const isHealth = path === "/healthz";
  const allowed = portal === null || isHealth
    || (portal === "customers" && path.startsWith("/customer-portal"))
    || (portal === "drivers" && (path.startsWith("/driver/") || isAuth))
    || (portal === "app" && !path.startsWith("/customer-portal")
      && (!path.startsWith("/driver/") || isDriverAssignment));
  if (!allowed) {
    res.status(403).json({ error: "This portal cannot access that API route" });
    return;
  }
  next();
});
app.use(cookieParser());
app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(authMiddleware);

app.use("/api", router);

export default app;
