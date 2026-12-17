import { describe, expect, it } from "vitest";

import type { RequestStatus, Role } from "@/lib/domain";
import {
  ALLOWED_TRANSITIONS,
  evaluateTransition,
  getAllowedTargets,
  isTerminalStatus,
} from "@/lib/workflow";

const owner = { id: "usr_maya", role: "Creator" as const };
const otherCreator = { id: "usr_jonas", role: "Creator" as const };
const reviewer = { id: "usr_amara", role: "Reviewer" as const };

function state(status: RequestStatus) {
  return { status, createdBy: owner.id };
}

describe("workflow graph", () => {
  it("declares the expected edges and terminal states", () => {
    expect(ALLOWED_TRANSITIONS).toEqual({
      Draft: ["Submitted", "Cancelled"],
      Submitted: ["Approved", "Rejected", "Cancelled"],
      Approved: [],
      Rejected: [],
      Cancelled: [],
    });
    expect(isTerminalStatus("Approved")).toBe(true);
    expect(isTerminalStatus("Rejected")).toBe(true);
    expect(isTerminalStatus("Cancelled")).toBe(true);
    expect(isTerminalStatus("Draft")).toBe(false);
    expect(isTerminalStatus("Submitted")).toBe(false);
  });
});

describe("getAllowedTargets", () => {
  it("shows only owner transitions to the owning creator", () => {
    expect(getAllowedTargets(state("Draft"), owner)).toEqual([
      "Submitted",
      "Cancelled",
    ]);
    expect(getAllowedTargets(state("Submitted"), owner)).toEqual(["Cancelled"]);
    expect(getAllowedTargets(state("Approved"), owner)).toEqual([]);
    expect(getAllowedTargets(state("Rejected"), owner)).toEqual([]);
    expect(getAllowedTargets(state("Cancelled"), owner)).toEqual([]);
  });

  it("hides transitions from creators who do not own the request", () => {
    for (const status of ["Draft", "Submitted"] as const) {
      expect(getAllowedTargets(state(status), otherCreator)).toEqual([]);
    }
  });

  it("gives reviewers only the review decisions for submitted requests", () => {
    expect(getAllowedTargets(state("Draft"), reviewer)).toEqual([]);
    expect(getAllowedTargets(state("Submitted"), reviewer)).toEqual([
      "Approved",
      "Rejected",
    ]);
    expect(getAllowedTargets(state("Approved"), reviewer)).toEqual([]);
    expect(getAllowedTargets(state("Rejected"), reviewer)).toEqual([]);
    expect(getAllowedTargets(state("Cancelled"), reviewer)).toEqual([]);
  });
});

describe("evaluateTransition", () => {
  const cases: Array<{
    name: string;
    status: RequestStatus;
    actor: { id: string; role: Role };
    target: RequestStatus;
    allowed: boolean;
    reason?: string;
    httpStatus?: number;
  }> = [
    {
      name: "owner submits a draft",
      status: "Draft",
      actor: owner,
      target: "Submitted",
      allowed: true,
    },
    {
      name: "owner cancels a draft",
      status: "Draft",
      actor: owner,
      target: "Cancelled",
      allowed: true,
    },
    {
      name: "owner cannot self-approve a draft",
      status: "Draft",
      actor: owner,
      target: "Approved",
      allowed: false,
      reason: "ROLE_NOT_ALLOWED",
      httpStatus: 403,
    },
    {
      name: "owner cannot self-reject a draft",
      status: "Draft",
      actor: owner,
      target: "Rejected",
      allowed: false,
      reason: "ROLE_NOT_ALLOWED",
      httpStatus: 403,
    },
    {
      name: "cannot move back to draft",
      status: "Draft",
      actor: owner,
      target: "Draft",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
    {
      name: "another creator cannot submit the draft",
      status: "Draft",
      actor: otherCreator,
      target: "Submitted",
      allowed: false,
      reason: "NOT_REQUEST_OWNER",
      httpStatus: 403,
    },
    {
      name: "another creator cannot cancel the draft",
      status: "Draft",
      actor: otherCreator,
      target: "Cancelled",
      allowed: false,
      reason: "NOT_REQUEST_OWNER",
      httpStatus: 403,
    },
    {
      name: "reviewer cannot submit a draft",
      status: "Draft",
      actor: reviewer,
      target: "Submitted",
      allowed: false,
      reason: "ROLE_NOT_ALLOWED",
      httpStatus: 403,
    },
    {
      name: "reviewer cannot cancel a draft",
      status: "Draft",
      actor: reviewer,
      target: "Cancelled",
      allowed: false,
      reason: "ROLE_NOT_ALLOWED",
      httpStatus: 403,
    },
    {
      name: "reviewer cannot approve a draft",
      status: "Draft",
      actor: reviewer,
      target: "Approved",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
    {
      name: "reviewer cannot reject a draft",
      status: "Draft",
      actor: reviewer,
      target: "Rejected",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
    {
      name: "reviewer approves a submitted request",
      status: "Submitted",
      actor: reviewer,
      target: "Approved",
      allowed: true,
    },
    {
      name: "reviewer rejects a submitted request",
      status: "Submitted",
      actor: reviewer,
      target: "Rejected",
      allowed: true,
    },
    {
      name: "reviewer cannot cancel a submitted request",
      status: "Submitted",
      actor: reviewer,
      target: "Cancelled",
      allowed: false,
      reason: "ROLE_NOT_ALLOWED",
      httpStatus: 403,
    },
    {
      name: "owner cannot approve their submitted request",
      status: "Submitted",
      actor: owner,
      target: "Approved",
      allowed: false,
      reason: "ROLE_NOT_ALLOWED",
      httpStatus: 403,
    },
    {
      name: "owner cannot reject their submitted request",
      status: "Submitted",
      actor: owner,
      target: "Rejected",
      allowed: false,
      reason: "ROLE_NOT_ALLOWED",
      httpStatus: 403,
    },
    {
      name: "owner cancels a submitted request before approval",
      status: "Submitted",
      actor: owner,
      target: "Cancelled",
      allowed: true,
    },
    {
      name: "another creator cannot cancel a submitted request",
      status: "Submitted",
      actor: otherCreator,
      target: "Cancelled",
      allowed: false,
      reason: "NOT_REQUEST_OWNER",
      httpStatus: 403,
    },
    {
      name: "approved requests cannot be cancelled",
      status: "Approved",
      actor: owner,
      target: "Cancelled",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
    {
      name: "approved requests cannot be approved twice",
      status: "Approved",
      actor: reviewer,
      target: "Approved",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
    {
      name: "rejected requests cannot be submitted",
      status: "Rejected",
      actor: owner,
      target: "Submitted",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
    {
      name: "rejected requests cannot be cancelled",
      status: "Rejected",
      actor: owner,
      target: "Cancelled",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
    {
      name: "cancelled requests cannot be resubmitted",
      status: "Cancelled",
      actor: owner,
      target: "Submitted",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
    {
      name: "cancelled requests cannot be approved",
      status: "Cancelled",
      actor: reviewer,
      target: "Approved",
      allowed: false,
      reason: "INVALID_TRANSITION",
      httpStatus: 409,
    },
  ];

  it.each(cases)("$name", ({ status, actor, target, allowed, reason, httpStatus }) => {
    const result = evaluateTransition(state(status), actor, target);

    expect(result.allowed).toBe(allowed);
    if (!result.allowed) {
      expect(result.reason).toBe(reason);
      expect(result.httpStatus).toBe(httpStatus);
      expect(result.message.length).toBeGreaterThan(0);
    }
  });

  it("reports which targets the actor could have chosen instead", () => {
    const ownerApproving = evaluateTransition(state("Draft"), owner, "Approved");
    expect(ownerApproving.allowed).toBe(false);
    if (!ownerApproving.allowed) {
      expect(ownerApproving.allowedTargets).toEqual(["Submitted", "Cancelled"]);
    }

    const reviewerOnApproved = evaluateTransition(
      state("Approved"),
      reviewer,
      "Approved",
    );
    expect(reviewerOnApproved.allowed).toBe(false);
    if (!reviewerOnApproved.allowed) {
      expect(reviewerOnApproved.allowedTargets).toEqual([]);
    }
  });
});
