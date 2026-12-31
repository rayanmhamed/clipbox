import cors from "cors";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.js";
import { devicesRouter } from "./routes/devices.js";
import { healthRouter } from "./routes/health.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: false, // API-only service
    })
  );

  app.use(
    cors({
      origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(",").map((s) => s.trim()),
      credentials: true,
    })
  );

  app.use(express.json({ limit: "256kb" }));

  // Minimal cookie parser for the refresh token cookie (no external dep).
  app.use((req, _res, next) => {
    const header = req.header("cookie");
    const cookies: Record<string, string> = {};
    if (header) {
      for (const part of header.split(";")) {
        const idx = part.indexOf("=");
        if (idx === -1) continue;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) cookies[key] = decodeURIComponent(val);
      }
    }
    (req as typeof req & { cookies?: Record<string, string> }).cookies = cookies;
    next();
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      error: {
        code: "rate_limited",
        message: "Too many requests, please try again later",
      },
    },
  });

  app.use("/v1/auth", authLimiter);

  app.use(healthRouter);
  app.use(authRouter);
  app.use(devicesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
