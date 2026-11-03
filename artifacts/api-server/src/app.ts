import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import cookieParser from "cookie-parser";
import { authMiddleware } from "./middlewares/authMiddleware";
import router from "./routes";
import { logger } from "./lib/logger";
import { getTrustedOrigin, isTrustedWebOrigin } from "./lib/auth-redirects";
import {
  getApiRequestPortal,
  isPortalApiPathAllowed,
  shouldRejectUntrustedUnsafeApiRequest,
} from "./lib/portal-security";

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
  const origin = req.get("Origin");
  if (shouldRejectUntrustedUnsafeApiRequest(req.method, req.path, origin)) {
    res.status(403).json({ error: "Untrusted request origin" });
    return;
  }
  next();
});
app.use("/api", (req, res, next) => {
  let portal: ReturnType<typeof getApiRequestPortal>;
  try {
    const hostname = new URL(getTrustedOrigin(req.headers)).hostname;
    portal = getApiRequestPortal(hostname, req.path);
  } catch {
    res.status(400).json({ error: "Untrusted request host" });
    return;
  }
  const path = req.path.replace(/\/+$/, "") || "/";
  if (!isPortalApiPathAllowed(portal, path)) {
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
