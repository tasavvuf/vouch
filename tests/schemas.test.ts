import { describe, expect, it } from "vitest";

import {
  createRequestSchema,
  listRequestsQuerySchema,
  switchSessionSchema,
  transitionRequestSchema,
  updateDraftSchema,
} from "@/lib/schemas";

function firstIssue(result: {
  success: boolean;
  error?: { issues: Array<{ path: PropertyKey[]; message: string }> };
}) {
  return result.error?.issues[0];
}

describe("createRequestSchema", () => {
  it("trims and accepts a valid payload", () => {
    const parsed = createRequestSchema.parse({
      title: "  New laptops  ",
      description: "  Replace the three oldest machines.  ",
    });
    expect(parsed).toEqual({
      title: "New laptops",
      description: "Replace the three oldest machines.",
    });
  });

  it("rejects missing and whitespace-only fields", () => {
    const missing = createRequestSchema.safeParse({});
    expect(missing.success).toBe(false);
    expect(firstIssue(missing)?.message).toBe("Title is required.");

    const blank = createRequestSchema.safeParse({
      title: "   ",
      description: "\n\t",
    });
    expect(blank.success).toBe(false);
    expect(blank.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "title",
      "description",
    ]);
  });

  it("enforces maximum lengths", () => {
    const longTitle = createRequestSchema.safeParse({
      title: "a".repeat(121),
      description: "Valid description",
    });
    expect(longTitle.success).toBe(false);
    expect(firstIssue(longTitle)?.message).toContain("120");

    const longDescription = createRequestSchema.safeParse({
      title: "Valid title",
      description: "a".repeat(2001),
    });
    expect(longDescription.success).toBe(false);
    expect(firstIssue(longDescription)?.message).toContain("2000");
  });

  it("rejects client-injected workflow fields", () => {
    for (const extra of [
      { status: "Approved" },
      { createdBy: "usr_amara" },
      { reviewedBy: "usr_amara" },
      { createdAt: "2026-01-01T00:00:00.000Z" },
    ]) {
      const result = createRequestSchema.safeParse({
        title: "Injected",
        description: "Attempting to bypass the workflow.",
        ...extra,
      });
      expect(result.success).toBe(false);
      expect(firstIssue(result)?.message).toContain("Unrecognized key");
    }
  });
});

describe("updateDraftSchema", () => {
  it("accepts partial updates and requires at least one field", () => {
    expect(updateDraftSchema.safeParse({ title: "Updated" }).success).toBe(true);
    expect(updateDraftSchema.safeParse({ description: "Updated" }).success).toBe(
      true,
    );
    const empty = updateDraftSchema.safeParse({});
    expect(empty.success).toBe(false);
    expect(firstIssue(empty)?.message).toBe(
      "Provide a title or description to update.",
    );
  });

  it("still rejects unknown fields and blank values", () => {
    expect(
      updateDraftSchema.safeParse({ title: "Updated", status: "Submitted" })
        .success,
    ).toBe(false);
    expect(updateDraftSchema.safeParse({ title: "  " }).success).toBe(false);
  });
});

describe("transitionRequestSchema", () => {
  it("accepts each allowed target status", () => {
    for (const to of ["Submitted", "Approved", "Rejected", "Cancelled"]) {
      expect(transitionRequestSchema.safeParse({ to }).success).toBe(true);
    }
  });

  it("rejects Draft and unknown target statuses", () => {
    expect(transitionRequestSchema.safeParse({ to: "Draft" }).success).toBe(false);
    expect(transitionRequestSchema.safeParse({ to: "Deleted" }).success).toBe(
      false,
    );
  });

  it("allows a note only when approving or rejecting", () => {
    expect(
      transitionRequestSchema.safeParse({ to: "Approved", note: "Fine by me." })
        .success,
    ).toBe(true);
    expect(
      transitionRequestSchema.safeParse({ to: "Rejected", note: "Not this quarter." })
        .success,
    ).toBe(true);

    for (const to of ["Submitted", "Cancelled"]) {
      const result = transitionRequestSchema.safeParse({ to, note: "Sneaky" });
      expect(result.success).toBe(false);
      expect(firstIssue(result)?.path).toEqual(["note"]);
    }
  });

  it("caps note length and rejects extra fields", () => {
    expect(
      transitionRequestSchema.safeParse({
        to: "Approved",
        note: "a".repeat(501),
      }).success,
    ).toBe(false);
    expect(
      transitionRequestSchema.safeParse({
        to: "Approved",
        reviewedBy: "usr_amara",
      }).success,
    ).toBe(false);
  });
});

describe("listRequestsQuerySchema and switchSessionSchema", () => {
  it("validates list filters", () => {
    expect(listRequestsQuerySchema.parse({ status: "Draft", q: " venue " })).toEqual(
      { status: "Draft", q: "venue" },
    );
    expect(listRequestsQuerySchema.safeParse({ status: "Unknown" }).success).toBe(
      false,
    );
    expect(
      listRequestsQuerySchema.safeParse({ status: "Draft", createdBy: "usr_jonas" })
        .success,
    ).toBe(false);
  });

  it("requires a non-empty user id when switching sessions", () => {
    expect(switchSessionSchema.safeParse({ userId: "usr_maya" }).success).toBe(
      true,
    );
    expect(switchSessionSchema.safeParse({ userId: "  " }).success).toBe(false);
    expect(
      switchSessionSchema.safeParse({ userId: "usr_maya", role: "Reviewer" }).success,
    ).toBe(false);
  });
});
