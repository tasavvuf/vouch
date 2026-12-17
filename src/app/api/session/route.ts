import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

import {
  SESSION_COOKIE_NAME,
  getSessionUser,
  setSessionCookie,
} from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import {
  handleRoute,
  ok,
  parseWith,
  readJsonBody,
} from "@/lib/http";
import { getRepository, isPersistentStorageConfigured } from "@/lib/repository";
import { switchSessionSchema } from "@/lib/schemas";

export async function GET(): Promise<Response> {
  return handleRoute(async () => {
    const repository = getRepository();
    const user = await getSessionUser(repository);
    if (!user) {
      throw new AppError(
        "UNAUTHENTICATED",
        401,
        "No active session. Select a demo identity to continue.",
      );
    }
    return ok({
      user,
      storage: isPersistentStorageConfigured() ? "postgres" : "memory",
    });
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleRoute(async () => {
    const body = await readJsonBody(request);
    const { userId } = parseWith(switchSessionSchema, body);
    const repository = getRepository();
    const user = await repository.findUserById(userId);

    if (!user) {
      throw new AppError("NOT_FOUND", 404, "That demo identity does not exist.");
    }

    await setSessionCookie(user.id);

    return ok({
      user,
      storage: isPersistentStorageConfigured() ? "postgres" : "memory",
    });
  });
}

export async function DELETE(): Promise<NextResponse> {
  return handleRoute(async () => {
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE_NAME);
    return ok({ signedOut: true });
  });
}
