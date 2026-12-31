export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "version_conflict"
  | "validation_error"
  | "rate_limited"
  | "internal_error";

export class AppError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: Record<string, unknown>) {
  return new AppError(400, "bad_request", message, details);
}

export function unauthorized(message = "Unauthorized") {
  return new AppError(401, "unauthorized", message);
}

export function forbidden(message = "Forbidden") {
  return new AppError(403, "forbidden", message);
}

export function notFound(message = "Not found") {
  return new AppError(404, "not_found", message);
}

export function conflict(message: string, details?: Record<string, unknown>) {
  return new AppError(409, "conflict", message, details);
}

export function versionConflict(details?: Record<string, unknown>) {
  return new AppError(
    409,
    "version_conflict",
    "Item was modified on another device",
    details
  );
}
