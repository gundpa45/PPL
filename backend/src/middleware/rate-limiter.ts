import rateLimit from "express-rate-limit";
import { env, isTest } from "../config/env.js";

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : env.RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests from this IP; please try again shortly.",
    },
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 1_000 : 25,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many authentication attempts; please wait before retrying.",
    },
  },
});
