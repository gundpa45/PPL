import { timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { findUserBySession } from "./auth.repository.js";
import { digestSessionToken } from "./auth.service.js";

export const SESSION_COOKIE = "sid";

export async function requireAuth(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const token = request.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string" || token.length === 0) {
    response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
    return;
  }

  try {
    const user = await findUserBySession(digestSessionToken(token));
    if (!user) {
      response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
      return;
    }
    request.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function assertAllowedOrigin(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const origin = request.get("origin");
  const expectedOrigin = request.app.locals.allowedOrigin as string;
  const isMutating = !["GET", "HEAD", "OPTIONS"].includes(request.method);

  if (isMutating && origin && !constantTimeStringEqual(origin, expectedOrigin)) {
    response.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "Request origin is not allowed" } });
    return;
  }
  next();
}

function constantTimeStringEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}
