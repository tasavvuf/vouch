import { cookies } from "next/headers";

import { createSessionToken, verifySessionToken } from "@/lib/auth/token";
import type { User } from "@/lib/domain";
import type { VouchRepository } from "@/lib/repository/types";

export const SESSION_COOKIE_NAME = "vouch_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * Demo sessions are intentionally lightweight: the signed cookie carries only
 * a user id, and the role is always loaded from the users table. In production
 * this module is the seam where a real identity provider would plug in.
 */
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
