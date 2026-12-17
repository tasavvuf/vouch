import { beforeEach, describe, expect, it } from "vitest";

import type { User } from "@/lib/domain";
import { AppError, type ErrorCode } from "@/lib/errors";
import { MemoryRepository } from "@/lib/repository/memory";
import { RequestService } from "@/lib/requests/service";

let repository: MemoryRepository;
let service: RequestService;
let maya: User;
let jonas: User;
let amara: User;

beforeEach(async () => {
  repository = new MemoryRepository();
  service = new RequestService(repository);
  maya = (await repository.findUserById("usr_maya")) as User;
  jonas = (await repository.findUserById("usr_jonas")) as User;
  amara = (await repository.findUserById("usr_amara")) as User;
});

async function captureError(promise: Promise<unknown>): Promise<AppError> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(AppError);
  return caught as AppError;
}

async function expectError(
  promise: Promise<unknown>,
  code: ErrorCode,
  httpStatus: number,
): Promise<AppError> {
  const error = await captureError(promise);
  expect(error.code).toBe(code);
  expect(error.httpStatus).toBe(httpStatus);
  return error;
}

describe("listing and visibility", () => {
  it("shows creators only their own requests", async () => {
    const mayaRequests = await service.listRequests(maya);
    const jonasRequests = await service.listRequests(jonas);
    const reviewerRequests = await service.listRequests(amara);

    expect(mayaRequests).toHaveLength(6);
    expect(jonasRequests).toHaveLength(4);
    expect(reviewerRequests).toHaveLength(10);
    expect(mayaRequests.every((request) => request.createdBy === maya.id)).toBe(
      true,
    );
    expect(reviewerRequests.every((request) => request.creator.id !== undefined)).toBe(
      true,
    );
  });

  it("supports status and text filters without leaking other creators' data", async () => {
    const drafts = await service.listRequests(maya, { status: "Draft" });
    expect(drafts.map((request) => request.id).sort()).toEqual([
      "req_analytics_access",
      "req_venue_shortlist",
    ]);

    const search = await service.listRequests(amara, { q: "invoice migration" });
    expect(search.map((request) => request.id)).toEqual(["req_billing_contractor"]);

    const crossCreatorSearch = await service.listRequests(maya, {
      q: "invoice migration",
    });
    expect(crossCreatorSearch).toEqual([]);
  });

  it("returns requests in newest-updated-first order", async () => {
    const requests = await service.listRequests(amara);
    const timestamps = requests.map((request) => request.updatedAt);
    expect(timestamps).toEqual([...timestamps].sort().reverse());
  });
});

describe("creating drafts", () => {
  it("creates a draft owned by the acting creator", async () => {
    const created = await service.createRequest(maya, {
      title: "New monitor",
      description: "Replace the failing display in the design pod.",
    });

    expect(created.id).toMatch(/^req_[0-9a-f-]{36}$/);
    expect(created.status).toBe("Draft");
    expect(created.createdBy).toBe(maya.id);
    expect(created.creator.name).toBe("Maya Chen");
    expect(created.submittedAt).toBeNull();
    expect(created.reviewedAt).toBeNull();
    expect(created.reviewer).toBeNull();
    expect(await repository.findRequestById(created.id)).not.toBeNull();
  });

  it("rejects creation by a reviewer", async () => {
    const error = await expectError(
      service.createRequest(amara, {
        title: "Not allowed",
        description: "Reviewers cannot create requests.",
      }),
      "FORBIDDEN",
      403,
    );
    expect(error.details?.reason).toBe("ROLE_NOT_ALLOWED");
  });
});

describe("reading a single request", () => {
  it("lets the owner and reviewers read a request", async () => {
    const own = await service.getRequest(maya, "req_venue_shortlist");
    expect(own.title).toBe("Offsite venue shortlist");

    const asReviewer = await service.getRequest(amara, "req_venue_shortlist");
    expect(asReviewer.id).toBe(own.id);
  });

  it("blocks another creator and hides missing requests", async () => {
    const forbidden = await expectError(
      service.getRequest(maya, "req_offsite_travel"),
      "FORBIDDEN",
      403,
    );
    expect(forbidden.details?.reason).toBe("NOT_REQUEST_OWNER");

    await expectError(
      service.getRequest(amara, "req_does_not_exist"),
      "NOT_FOUND",
      404,
    );
  });
});

describe("editing drafts", () => {
  it("updates only the provided fields on an owned draft", async () => {
    const updated = await service.updateDraft(maya, "req_venue_shortlist", {
      title: "Offsite venue shortlist, revised",
    });
    expect(updated.title).toBe("Offsite venue shortlist, revised");
    expect(updated.description).toContain("Shortlist three venues");
    expect(updated.status).toBe("Draft");
  });

  it("rejects edits from reviewers and other creators", async () => {
    await expectError(
      service.updateDraft(amara, "req_venue_shortlist", { title: "Reviewer edit" }),
      "FORBIDDEN",
      403,
    );
    await expectError(
      service.updateDraft(maya, "req_offsite_travel", { title: "Other creator edit" }),
      "FORBIDDEN",
      403,
    );
  });

  it("rejects edits once the request has been submitted", async () => {
    const error = await expectError(
      service.updateDraft(maya, "req_research_stipend", { title: "Too late" }),
      "CONFLICT",
      409,
    );
    expect(error.details?.status).toBe("Submitted");
  });

  it("returns a conflict when the draft changes between read and write", async () => {
    class RacingDraftRepository extends MemoryRepository {
      override async updateDraft() {
        return null;
      }
    }
    const racingService = new RequestService(new RacingDraftRepository());
    const error = await expectError(
      racingService.updateDraft(maya, "req_venue_shortlist", { title: "Race" }),
      "CONFLICT",
      409,
    );
    expect(error.details?.currentStatus).toBe("Draft");
  });
});

describe("transitions", () => {
  it("runs a full draft to approved flow with review metadata", async () => {
    const created = await service.createRequest(maya, {
      title: "Team lunch",
      description: "Celebrate the release with the whole product team.",
    });

    const submitted = await service.transition(maya, created.id, {
      to: "Submitted",
    });
    expect(submitted.status).toBe("Submitted");
    expect(submitted.submittedAt).not.toBeNull();
    expect(submitted.reviewedBy).toBeNull();

    const approved = await service.transition(amara, created.id, {
      to: "Approved",
      note: "  Approved for twelve people.  ",
    });
    expect(approved.status).toBe("Approved");
    expect(approved.reviewedBy).toBe(amara.id);
    expect(approved.reviewer?.name).toBe("Amara Okafor");
    expect(approved.reviewNote).toBe("Approved for twelve people.");
    expect(approved.reviewedAt).not.toBeNull();

    const error = await expectError(
      service.transition(amara, created.id, { to: "Rejected" }),
      "INVALID_TRANSITION",
      409,
    );
    expect(error.details).toMatchObject({
      from: "Approved",
      to: "Rejected",
      allowedTargets: [],
    });
  });

  it("allows rejection with an optional note and blocks further changes", async () => {
    const rejected = await service.transition(amara, "req_research_stipend", {
      to: "Rejected",
    });
    expect(rejected.status).toBe("Rejected");
    expect(rejected.reviewNote).toBeNull();

    await expectError(
      service.transition(maya, "req_research_stipend", { to: "Cancelled" }),
      "INVALID_TRANSITION",
      409,
    );
    await expectError(
      service.transition(amara, "req_research_stipend", { to: "Approved" }),
      "INVALID_TRANSITION",
      409,
    );
  });

  it("lets the owning creator cancel before approval", async () => {
    const fromDraft = await service.transition(maya, "req_venue_shortlist", {
      to: "Cancelled",
    });
    expect(fromDraft.status).toBe("Cancelled");
    expect(fromDraft.submittedAt).toBeNull();

    const fromSubmitted = await service.transition(maya, "req_research_stipend", {
      to: "Cancelled",
    });
    expect(fromSubmitted.status).toBe("Cancelled");
    expect(fromSubmitted.submittedAt).not.toBeNull();
    expect(fromSubmitted.reviewedAt).toBeNull();

    await expectError(
      service.transition(maya, "req_venue_shortlist", { to: "Submitted" }),
      "INVALID_TRANSITION",
      409,
    );
  });

  it("never allows cancellation after approval", async () => {
    const error = await expectError(
      service.transition(maya, "req_design_tools", { to: "Cancelled" }),
      "INVALID_TRANSITION",
      409,
    );
    expect(error.message).toContain("Approved");
  });

  it("enforces role and ownership on the backend", async () => {
    const creatorApproving = await expectError(
      service.transition(maya, "req_research_stipend", { to: "Approved" }),
      "FORBIDDEN",
      403,
    );
    expect(creatorApproving.details?.reason).toBe("ROLE_NOT_ALLOWED");

    const reviewerSubmitting = await expectError(
      service.transition(amara, "req_venue_shortlist", { to: "Submitted" }),
      "FORBIDDEN",
      403,
    );
    expect(reviewerSubmitting.details?.reason).toBe("ROLE_NOT_ALLOWED");

    const reviewerCancelling = await expectError(
      service.transition(amara, "req_research_stipend", { to: "Cancelled" }),
      "FORBIDDEN",
      403,
    );
    expect(reviewerCancelling.details?.reason).toBe("ROLE_NOT_ALLOWED");

    const otherCreator = await expectError(
      service.transition(maya, "req_offsite_travel", { to: "Submitted" }),
      "FORBIDDEN",
      403,
    );
    expect(otherCreator.details?.reason).toBe("NOT_REQUEST_OWNER");
    expect(otherCreator.details?.allowedTargets).toEqual([]);
  });

  it("rejects invalid transitions with the actor's allowed targets", async () => {
    const error = await expectError(
      service.transition(amara, "req_venue_shortlist", { to: "Approved" }),
      "INVALID_TRANSITION",
      409,
    );
    expect(error.details).toEqual({
      from: "Draft",
      to: "Approved",
      allowedTargets: [],
    });

    const ownerError = await expectError(
      service.transition(maya, "req_venue_shortlist", { to: "Approved" }),
      "FORBIDDEN",
      403,
    );
    expect(ownerError.details?.allowedTargets).toEqual(["Submitted", "Cancelled"]);
  });

  it("returns not found for unknown requests", async () => {
    await expectError(
      service.transition(amara, "req_missing", { to: "Approved" }),
      "NOT_FOUND",
      404,
    );
  });

  it("returns a conflict if another decision lands between read and write", async () => {
    class RacingTransitionRepository extends MemoryRepository {
      override async applyTransition() {
        return null;
      }
    }
    const racingService = new RequestService(new RacingTransitionRepository());
    const error = await expectError(
      racingService.transition(amara, "req_research_stipend", { to: "Approved" }),
      "CONFLICT",
      409,
    );
    expect(error.details?.currentStatus).toBe("Submitted");
  });

  it("keeps memory transitions atomic when the expected status is stale", async () => {
    const applied = await repository.applyTransition(
      "req_research_stipend",
      "Draft",
      { status: "Approved", updatedAt: new Date().toISOString() },
    );
    expect(applied).toBeNull();
    const current = await repository.findRequestById("req_research_stipend");
    expect(current?.status).toBe("Submitted");
  });
});
