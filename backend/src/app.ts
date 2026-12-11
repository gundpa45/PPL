import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env, isTest } from "./config/env.js";
import { assertAllowedOrigin } from "./features/auth/auth.middleware.js";
import { authRouter } from "./features/auth/auth.routes.js";
import { healthRouter } from "./features/health/health.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { globalRateLimiter } from "./middleware/rate-limiter.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { v1Router } from "./routes/v1.router.js";
import { logger } from "./utils/logger.js";

export const app = express();

app.disable("x-powered-by");
if (env.TRUST_PROXY) {
  app.set("trust proxy", 1);
}
app.locals.allowedOrigins = env.CORS_ORIGIN;

app.use(requestIdMiddleware);
app.use(helmet());
if (!isTest) {
  app.use(
    pinoHttp({
      logger,
      customProps: (req) => ({ requestId: req.requestId }),
      serializers: {
        req: (request) => ({ method: request.method, url: request.url }),
      },
    }),
  );
} else {
  app.use((req, _res, next) => {
    req.log = logger;
    next();
  });
}

app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-Auth-Mode"],
  }),
);
app.use(assertAllowedOrigin);
app.use(express.json({ limit: "64kb", strict: true }));
app.use(cookieParser());
app.use(globalRateLimiter);

app.use(healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/v1", v1Router);

app.use(notFoundHandler);
app.use(errorHandler);
