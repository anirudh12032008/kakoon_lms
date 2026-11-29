import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { config } from "./config/config";
import { authRouter } from "./modules/auth/auth.routes";
import { coursesRouter } from "./modules/courses/courses.routes";
import { enrollmentsRouter } from "./modules/enrollments/enrollments.routes";
import { arduinoRouter } from "./modules/arduino/arduino.routes";
import { projectsRouter } from "./modules/projects/projects.routes";
import { progressRouter } from "./modules/progress/progress.routes";
import { notFound, errorHandler } from "./middleware/error";
import { verifyAccessToken } from "./utils/tokens";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  // Global, gentle rate limit (auth routes add a tighter one of their own).
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 120,
      standardHeaders: true,
      legacyHeaders: false,
      // Per signed-in user, not per IP: a whole lab shares one campus address and
      // would otherwise exhaust a single bucket with editor autosaves.
      keyGenerator: (req) => {
        try {
          return verifyAccessToken((req.headers.authorization ?? "").slice(7)).sub;
        } catch {
          return req.ip ?? "anon";
        }
      },
    })
  );

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", uptime: process.uptime(), env: config.NODE_ENV });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/courses", coursesRouter);
  app.use("/api/enrollments", enrollmentsRouter);
  app.use("/api/projects", projectsRouter);
  app.use("/api/progress", progressRouter);
  app.use("/api/arduino", arduinoRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
