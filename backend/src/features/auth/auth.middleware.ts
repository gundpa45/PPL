import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../../errors/app-error.js";
import type { ProductionPermission } from "../../types/domain.js";
import { findUserBySession } from "./auth.repository.js";
import { digestSessionToken } from "./auth.service.js";

export const SESSION_COOKIE = "sid";

function extractSessionToken(request: Request): string | undefined {
  const authHeader = request.get("authorization");
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (bearer.length > 0) return bearer;
  }

  const cookieToken = request.cookies?.[SESSION_COOKIE];
  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return cookieToken;
  }

  return undefined;
}

export async function requireAuth(
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractSessionToken(request);
  if (!token) {
    next(new UnauthorizedError("Authentication required", "UNAUTHENTICATED"));
    return;
  }

  try {
    const user = await findUserBySession(digestSessionToken(token));
    if (!user) {
      next(new UnauthorizedError("Session is invalid or expired", "UNAUTHENTICATED"));
      return;
    }
    request.user = user;
    request.sessionToken = token;
    next();
  } catch (error) {
    next(error);
  }
}

export function requirePermission(permission: ProductionPermission): RequestHandler {
  return (request, _response, next) => {
    const user = request.user;
    if (!user) {
      next(new UnauthorizedError("Authentication required", "UNAUTHENTICATED"));
      return;
    }
    if (!user.permissions.includes(permission)) {
      next(
        new ForbiddenError(
          `Role '${user.roleLabel}' lacks required permission '${permission}'`,
          "PERMISSION_DENIED",
        ),
      );
      return;
    }
    next();
  };
}

export function requireAnyPermission(...permissions: ProductionPermission[]): RequestHandler {
  return (request, _response, next) => {
    const user = request.user;
    if (!user) {
      next(new UnauthorizedError("Authentication required", "UNAUTHENTICATED"));
      return;
    }
    const allowed = permissions.some((p) => user.permissions.includes(p));
    if (!allowed) {
      next(
        new ForbiddenError(
          `Role '${user.roleLabel}' lacks required permissions (${permissions.join(" or ")})`,
          "PERMISSION_DENIED",
        ),
      );
      return;
    }
    next();
  };
}

export function assertAllowedOrigin(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const origin = request.get("origin");
  const allowedOrigins = (request.app.locals.allowedOrigins as string[] | undefined) ?? [];
  const isMutating = !["GET", "HEAD", "OPTIONS"].includes(request.method);

  if (isMutating && origin) {
    const isAllowed = allowedOrigins.some((expected) => constantTimeStringEqual(origin, expected));
    if (!isAllowed) {
      response.status(403).json({
        error: {
          code: "ORIGIN_NOT_ALLOWED",
          message: "Request origin is not allowed",
          requestId: request.requestId,
        },
      });
      return;
    }
  }
  next();
}

function constantTimeStringEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}
