import { NextResponse } from "next/server";
import type { z } from "zod";

import { getSessionUser } from "@/lib/auth/session";
import type { User } from "@/lib/domain";
import { AppError, validationError } from "@/lib/errors";
import { getRepository } from "@/lib/repository";
import type { VouchRepository } from "@/lib/repository/types";
import { RequestService } from "@/lib/requests/service";

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ data }, init);
}

export function errorResponse(error: unknown): NextResponse<ApiErrorEnvelope> {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.httpStatus },
    );
  }

  console.error("[vouch] Unhandled API error:", error);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong on our side. Try again.",
      },
    },
    { status: 500 },
  );
}

/** Wraps a route handler so every thrown error becomes a structured response. */
export async function handleRoute(
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    return await handler();
  } catch (error) {
    return errorResponse(error);
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError(
      "INVALID_JSON",
      400,
      "Request body must be valid JSON.",
    );
  }
}

export function parseWith<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw validationError(
      result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  return result.data;
}

/**
 * Resolves the signed session cookie to a user record. Role and ownership are
 * always read from storage, never from the request payload.
 */
export async function authenticate(): Promise<{
  actor: User;
  repository: VouchRepository;
  service: RequestService;
}> {
  const repository = getRepository();
  const actor = await getSessionUser(repository);
  if (!actor) {
    throw new AppError(
      "UNAUTHENTICATED",
      401,
      "Select a demo identity to start a session.",
    );
  }
  return { actor, repository, service: new RequestService(repository) };
}
