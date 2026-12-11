export interface ErrorDetail {
  path?: string;
  message: string;
}

export class AppError extends Error {
  public readonly details?: ErrorDetail[];

  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    details?: ErrorDetail[],
  ) {
    super(message);
    this.name = new.target.name;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, code = "BAD_REQUEST", details?: ErrorDetail[]) {
    super(message, 400, code, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", code = "UNAUTHENTICATED") {
    super(message, 401, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You do not have permission to perform this action",
    code = "FORBIDDEN",
  ) {
    super(message, 403, code);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Requested resource was not found", code = "NOT_FOUND") {
    super(message, 404, code);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = "CONFLICT") {
    super(message, 409, code);
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(message: string, code = "BUSINESS_RULE_VIOLATION", details?: ErrorDetail[]) {
    super(message, 422, code, details);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = "Too many requests", code = "RATE_LIMITED") {
    super(message, 429, code);
  }
}
