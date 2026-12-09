import { Router, type Response } from "express";
import rateLimit from "express-rate-limit";
import { isProduction, env } from "../../config/env.js";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody } from "../../middleware/validate-body.js";
import { requireAuth, SESSION_COOKIE } from "./auth.middleware.js";
import { login, logout, register } from "./auth.service.js";
import { credentialsSchema } from "./auth.validation.js";

export const authRouter = Router();

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many authentication attempts" } },
});

function cookieOptions() {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/api/auth",
    maxAge: env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

function setSessionCookie(response: Response, token: string): void {
  response.cookie(SESSION_COOKIE, token, cookieOptions());
}

authRouter.post(
  "/register",
  authRateLimit,
  validateBody(credentialsSchema),
  asyncHandler(async (request, response) => {
    const result = await register(request.body);
    setSessionCookie(response, result.token);
    response.status(201).json({ data: { user: result.user } });
  }),
);

authRouter.post(
  "/login",
  authRateLimit,
  validateBody(credentialsSchema),
  asyncHandler(async (request, response) => {
    const result = await login(request.body);
    setSessionCookie(response, result.token);
    response.json({ data: { user: result.user } });
  }),
);

authRouter.post(
  "/logout",
  requireAuth,
  asyncHandler(async (request, response) => {
    const token = request.cookies?.[SESSION_COOKIE] as string;
    await logout(token);
    response.clearCookie(SESSION_COOKIE, cookieOptions());
    response.status(204).end();
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  (request, response) => {
    response.json({ data: { user: request.user } });
  },
);
