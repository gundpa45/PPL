import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { authRouter } from "./features/auth/auth.routes.js";
import { assertAllowedOrigin } from "./features/auth/auth.middleware.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { logger } from "./utils/logger.js";

export const app = express();
app.disable("x-powered-by");
app.locals.allowedOrigin = env.CORS_ORIGIN;

app.use(helmet());
app.use(pinoHttp({
  logger,
  serializers: {
    req: (request) => ({ method: request.method, url: request.url }),
  },
}));
app.use(cors({
  origin: env.CORS_ORIGIN,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type"],
}));
app.use(assertAllowedOrigin);
app.use(express.json({ limit: "10kb", strict: true }));
app.use(cookieParser());
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}));

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});
app.use("/api/auth", authRouter);
app.use(notFoundHandler);
app.use(errorHandler);
