import { createHmac, timingSafeEqual } from "node:crypto";

const DEV_FALLBACK_SECRET = "vouch-local-development-session-secret";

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

/**
 * Verifies the HMAC signature in constant time and returns the user id.
 * Any malformed or tampered token yields null.
 */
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
