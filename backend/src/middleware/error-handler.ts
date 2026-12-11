import type { ErrorRequestHandler, RequestHandler } from "express";
import { mapPgErrorToAppError } from "../db/errors.js";
import { AppError } from "../errors/app-error.js";

export const notFoundHandler: RequestHandler = (request, response) => {
  response.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: `No route for ${request.method} ${request.path}`,
      requestId: request.requestId,
    },
  });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, request, response, _next) => {
  if (response.headersSent) return;

  const pgMapped = mapPgErrorToAppError(error);
  const resolved = pgMapped ?? error;
  const bodyParserError = getBodyParserError(resolved);

  let statusCode = 500;
  let code = "INTERNAL_SERVER_ERROR";
  let message = "An unexpected error occurred";
  let details: unknown;

  if (resolved instanceof AppError) {
    statusCode = resolved.statusCode;
    code = resolved.code;
    message = resolved.message;
    details = resolved.details;
  } else if (isHttpError(resolved)) {
    statusCode = resolved.statusCode;
    code = resolved.code;
    message = resolved.message;
  } else if (bodyParserError) {
    statusCode = bodyParserError.statusCode;
    code = bodyParserError.code;
    message = bodyParserError.message;
  }

  if (statusCode >= 500) {
    request.log.error({ err: error, requestId: request.requestId }, "Unhandled server error");
  } else {
    request.log.warn({ code, statusCode, message, requestId: request.requestId }, "Request rejected");
  }

  const payload: {
    error: {
      code: string;
      message: string;
      requestId?: string;
      details?: unknown;
    };
  } = {
    error: {
      code,
      message,
    },
  };

  if (request.requestId) {
    payload.error.requestId = request.requestId;
  }
  if (details !== undefined) {
    payload.error.details = details;
  }

  response.status(statusCode).json(payload);
};

function getBodyParserError(
  error: unknown,
): { statusCode: number; code: string; message: string } | undefined {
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
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    "code" in error &&
    typeof error.code === "string"
  );
}
