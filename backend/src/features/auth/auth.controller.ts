import type { Request, Response } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import { env, isProduction } from "../../config/env.js";
import { ForbiddenError } from "../../errors/app-error.js";
import { SESSION_COOKIE } from "./auth.middleware.js";
import { getRolesCatalog, loginUser, logoutUser, registerUser } from "./auth.service.js";
import type { LoginInput, RegisterInput } from "./auth.validation.js";

function sessionCookieOptions() {
  const sameSite = env.COOKIE_SAME_SITE;
  return {
    httpOnly: true,
    secure: isProduction || sameSite === "none",
    sameSite,
    path: "/api",
    maxAge: env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

function extractClientMeta(request: Request): { ipAddress?: string; userAgent?: string } {
  const meta: { ipAddress?: string; userAgent?: string } = {};
  if (request.ip) meta.ipAddress = request.ip;
  const ua = request.get("user-agent");
  if (ua) meta.userAgent = ua.slice(0, 500);
  return meta;
}

export async function handleRegister(
  request: Request<ParamsDictionary, unknown, RegisterInput>,
  response: Response,
): Promise<void> {
  if (!env.ALLOW_PUBLIC_REGISTRATION) {
    throw new ForbiddenError(
      "Public self-registration is disabled in this environment. Contact your ERP administrator.",
      "REGISTRATION_DISABLED",
    );
  }
  const result = await registerUser(request.body, extractClientMeta(request));
  response.cookie(SESSION_COOKIE, result.token, sessionCookieOptions());
  const data: Record<string, unknown> = { user: result.user };
  if (request.get("x-auth-mode") === "bearer") {
    data.accessToken = result.token;
    data.expiresAt = result.expiresAt.toISOString();
  }
  response.status(201).json({ data });
}

export async function handleLogin(
  request: Request<ParamsDictionary, unknown, LoginInput>,
  response: Response,
): Promise<void> {
  const result = await loginUser(request.body, extractClientMeta(request));
  response.cookie(SESSION_COOKIE, result.token, sessionCookieOptions());
  const data: Record<string, unknown> = { user: result.user };
  if (request.get("x-auth-mode") === "bearer") {
    data.accessToken = result.token;
    data.expiresAt = result.expiresAt.toISOString();
  }
  response.json({ data });
}

export async function handleLogout(request: Request, response: Response): Promise<void> {
  if (request.sessionToken) {
    await logoutUser(request.sessionToken);
  }
  response.clearCookie(SESSION_COOKIE, sessionCookieOptions());
  response.status(204).end();
}

export function handleMe(request: Request, response: Response): void {
  response.json({ data: { user: request.user } });
}

export async function handleGetRoles(_request: Request, response: Response): Promise<void> {
  const roles = await getRolesCatalog();
  response.json({ data: roles });
}
