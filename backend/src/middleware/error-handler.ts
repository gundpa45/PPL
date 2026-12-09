import type { ErrorRequestHandler, RequestHandler } from "express";
import { isProduction } from "../config/env.js";

export const notFoundHandler: RequestHandler = (request, response) => {
  response.status(404).json({
    error: { code: "NOT_FOUND", message: `No route for ${request.method} ${request.path}` },
  });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, request, response, _next) => {
  if (response.headersSent) return;

  const bodyParserError = getBodyParserError(error);
  const statusCode = isHttpError(error) ? error.statusCode : bodyParserError?.statusCode ?? 500;
  const code = isHttpError(error)
    ? error.code
    : bodyParserError?.code ?? "INTERNAL_SERVER_ERROR";
  request.log.error({ err: error }, "Request failed");

  response.status(statusCode).json({
    error: {
      code,
      message: isHttpError(error)
        ? error.message
        : bodyParserError?.message ?? "An unexpected error occurred",
    },
  });
};

function getBodyParserError(error: unknown): { statusCode: number; code: string; message: string } | undefined {
  if (typeof error !== "object" || error === null || !("type" in error)) return undefined;
  if (error.type === "entity.parse.failed") {
    return { statusCode: 400, code: "INVALID_JSON", message: "Request body must contain valid JSON" };
  }
  if (error.type === "entity.too.large") {
    return { statusCode: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" };
  }
  return undefined;
}

function isHttpError(error: unknown): error is Error & { statusCode: number; code: string } {
  return typeof error === "object"
    && error !== null
    && "statusCode" in error
    && typeof error.statusCode === "number"
    && "code" in error
    && typeof error.code === "string";
}
