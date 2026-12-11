import type { RequestHandler } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import type { ZodType } from "zod";
import { BadRequestError } from "../errors/app-error.js";

function formatZodIssues(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>) {
  return issues.map(({ path, message }) => ({
    path: path.map((p) => String(p)).join("."),
    message,
  }));
}

export function validateBody<T, P extends ParamsDictionary = ParamsDictionary>(
  schema: ZodType<T>,
): RequestHandler<P, unknown, T> {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      next(
        new BadRequestError(
          "Request body is invalid",
          "VALIDATION_ERROR",
          formatZodIssues(result.error.issues),
        ),
      );
      return;
    }
    request.body = result.data;
    next();
  };
}

export function validateQuery<T, P extends ParamsDictionary = ParamsDictionary>(
  schema: ZodType<T>,
): RequestHandler<P> {
  return (request, response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      next(
        new BadRequestError(
          "Query parameters are invalid",
          "VALIDATION_ERROR",
          formatZodIssues(result.error.issues),
        ),
      );
      return;
    }
    response.locals.validatedQuery = result.data;
    next();
  };
}

export function validateParams<T extends ParamsDictionary>(
  schema: ZodType<T>,
): RequestHandler<T> {
  return (request, _response, next) => {
    const result = schema.safeParse(request.params);
    if (!result.success) {
      next(
        new BadRequestError(
          "URL parameters are invalid",
          "VALIDATION_ERROR",
          formatZodIssues(result.error.issues),
        ),
      );
      return;
    }
    request.params = result.data;
    next();
  };
}
