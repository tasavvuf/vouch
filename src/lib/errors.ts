export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_JSON"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "CONFLICT"
  | "INTERNAL_ERROR";

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ErrorDetails {
  [key: string]: unknown;
}

/**
 * Application-level error carrying the HTTP status and stable machine code
 * that route handlers serialize into the API error envelope.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  readonly details?: ErrorDetails;

  constructor(
    code: ErrorCode,
    httpStatus: number,
    message: string,
    details?: ErrorDetails,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

export function validationError(issues: ValidationIssue[]): AppError {
  return new AppError(
    "VALIDATION_ERROR",
    400,
    issues[0]?.message ?? "The request payload is invalid.",
    { issues },
  );
}
