import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

export const requestIdMiddleware: RequestHandler = (request, response, next) => {
  const incoming = request.get("x-request-id");
  const requestId =
    typeof incoming === "string" && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)
      ? incoming
      : randomUUID();
  request.requestId = requestId;
  response.setHeader("X-Request-Id", requestId);
  next();
};
