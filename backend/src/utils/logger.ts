import pino from "pino";
import { env } from "../config/env.js";

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      "req.body.password",
      "req.body.currentPassword",
      "req.body.newPassword",
      "req.headers.authorization",
      "req.headers.cookie",
      "res.headers['set-cookie']",
      "err.body",
    ],
    censor: "[REDACTED]",
  },
});
