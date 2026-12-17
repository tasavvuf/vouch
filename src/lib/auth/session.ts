import { createHmac, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";

import type { User } from "@/lib/domain";
import type { VouchRepository } from "@/lib/repository/types";

export const SESSION_COOKIE_NAME = "vouch_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const DEV_FALLBACK_SECRET = "vouch-local-development-session-secret";

/**
 * Demo sessions are intentionally lightweight: the signed cookie carries only
 * a user id, and the role is always loaded from the users table. In production
 * this module is the seam where a real identity provider would plug in.
 */
function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET;
  if (configured && configured.length > 0) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured in production.");
  }
  return DEV_FALLBACK_SECRET;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function createSessionToken(
  userId: string,
  secret: string = getSessionSecret(),
): string {
  return `${userId}.${sign(userId, secret)}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  secret: string = getSessionSecret(),
): string | null {
  if (!token) return null;

  const separator = token.lastIndexOf(".");
  if (separator <= 0 || separator === token.length - 1) return null;

  const userId = token.slice(0, separator);
  const providedSignature = token.slice(separator + 1);
  const expectedSignature = sign(userId, secret);

  const provided = Buffer.from(providedSignature, "utf8");
  const expected = Buffer.from(expectedSignature, "utf8");
  if (provided.length !== expected.length) return null;
  if (!timingSafeEqual(provided, expected)) return null;

  return userId;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export async function getSessionUser(
  repository: VouchRepository,
): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) return null;
  return repository.findUserById(userId);
}

export async function setSessionCookie(userId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(
    SESSION_COOKIE_NAME,
    createSessionToken(userId),
    sessionCookieOptions(),
  );
}
