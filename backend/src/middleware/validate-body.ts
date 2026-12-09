import type { RequestHandler } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import type { ZodType } from "zod";

export function validateBody<T>(schema: ZodType<T>): RequestHandler<ParamsDictionary, unknown, T> {
  return (request, response, next) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      response.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Request body is invalid",
          details: result.error.issues.map(({ path, message }) => ({ path: path.join("."), message })),
        },
      });
      return;
    }
    request.body = result.data;
    next();
  };
}
