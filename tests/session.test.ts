import { describe, expect, it } from "vitest";

import { createSessionToken, verifySessionToken } from "@/lib/auth/token";

const SECRET = "test-secret-that-is-long-enough-for-hmac";

describe("session tokens", () => {
  it("round-trips a signed user id", () => {
    const token = createSessionToken("usr_maya", SECRET);
    expect(verifySessionToken(token, SECRET)).toBe("usr_maya");
  });

  it("rejects tampered user ids and signatures", () => {
    const token = createSessionToken("usr_maya", SECRET);
    const signature = token.slice(token.lastIndexOf(".") + 1);

    expect(verifySessionToken(`usr_amara.${signature}`, SECRET)).toBeNull();
    expect(
      verifySessionToken(`${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`, SECRET),
    ).toBeNull();
  });

  it("rejects tokens signed with a different secret", () => {
    const token = createSessionToken("usr_maya", SECRET);
    expect(verifySessionToken(token, "a-different-secret-value")).toBeNull();
  });

  it("rejects malformed tokens", () => {
    for (const token of [undefined, null, "", "usr_maya", "usr_maya.", ".abc", "a.b.c"]) {
      expect(verifySessionToken(token, SECRET)).toBeNull();
    }
  });
});
