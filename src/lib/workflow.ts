import type {
  RequestRecord,
  RequestStatus,
  Role,
  TransitionTarget,
  User,
} from "@/lib/domain";

/**
 * The complete status graph. Every backend transition check and every
 * client-side affordance derives from this table, so the two can never drift.
 */
export const ALLOWED_TRANSITIONS: Record<
  RequestStatus,
  readonly TransitionTarget[]
> = {
  Draft: ["Submitted", "Cancelled"],
  Submitted: ["Approved", "Rejected", "Cancelled"],
  Approved: [],
  Rejected: [],
  Cancelled: [],
};

type TransitionRule = "creator_owner" | "reviewer";

/** Who is permitted to perform each edge in the workflow graph. */
export const TRANSITION_RULES: Record<
  string,
  Partial<Record<TransitionTarget, TransitionRule>>
> = {
  Draft: {
    Submitted: "creator_owner",
    Cancelled: "creator_owner",
  },
  Submitted: {
    Approved: "reviewer",
    Rejected: "reviewer",
    Cancelled: "creator_owner",
  },
};

export const TRANSITION_LABELS: Record<TransitionTarget, string> = {
  Submitted: "Submit for review",
  Approved: "Approve",
  Rejected: "Reject",
  Cancelled: "Cancel request",
};

export type TransitionFailureReason =
  | "ROLE_NOT_ALLOWED"
  | "NOT_REQUEST_OWNER"
  | "INVALID_TRANSITION";

export interface TransitionFailure {
  allowed: false;
  reason: TransitionFailureReason;
  httpStatus: 403 | 409;
  message: string;
  allowedTargets: TransitionTarget[];
}

export interface TransitionSuccess {
  allowed: true;
  target: TransitionTarget;
  allowedTargets: TransitionTarget[];
}

export type TransitionEvaluation = TransitionSuccess | TransitionFailure;

type Actor = Pick<User, "id" | "role">;
type RequestState = Pick<RequestRecord, "status" | "createdBy">;

function ruleFor(
  from: RequestStatus,
  to: TransitionTarget,
): TransitionRule | undefined {
  return TRANSITION_RULES[from]?.[to];
}

function actorSatisfiesRule(
  rule: TransitionRule,
  request: RequestState,
  actor: Actor,
): boolean {
  if (rule === "reviewer") return actor.role === "Reviewer";
  return actor.role === "Creator" && actor.id === request.createdBy;
}

/**
 * Lists the statuses this actor may move the request into right now.
 * Used by the backend for error details and by the board to preview valid drops.
 */
export function getAllowedTargets(
  request: RequestState,
  actor: Actor,
): TransitionTarget[] {
  return ALLOWED_TRANSITIONS[request.status].filter((target) => {
    const rule = ruleFor(request.status, target);
    return rule ? actorSatisfiesRule(rule, request, actor) : false;
  });
}

/**
 * Centralized transition validation. This is the single authority on whether
 * a role, ownership, and state combination is legal.
 */
export function evaluateTransition(
  request: RequestState,
  actor: Actor,
  target: RequestStatus,
): TransitionEvaluation {
  const allowedTargets = getAllowedTargets(request, actor);

  if (!isTransitionTarget(target)) {
    return invalidTransition(request, target, allowedTargets);
  }

  const rule = ruleFor(request.status, target);

  // Target determines which role could ever perform the action. Check the role
  // first so a Creator attempting "approve" gets a clear 403 rather than a
  // confusing state-machine error.
  if (target === "Submitted" || target === "Cancelled") {
    if (actor.role !== "Creator") {
      return roleNotAllowed(target, actor.role, allowedTargets);
    }
  } else if (actor.role !== "Reviewer") {
    return roleNotAllowed(target, actor.role, allowedTargets);
  }

  if (!rule) {
    return invalidTransition(request, target, allowedTargets);
  }

  if (!actorSatisfiesRule(rule, request, actor)) {
    return {
      allowed: false,
      reason: "NOT_REQUEST_OWNER",
      httpStatus: 403,
      message: "Only the creator of this request can submit or cancel it.",
      allowedTargets,
    };
  }

  return { allowed: true, target, allowedTargets };
}

function isTransitionTarget(
  status: RequestStatus,
): status is TransitionTarget {
  return status !== "Draft";
}

function invalidTransition(
  request: RequestState,
  target: RequestStatus,
  allowedTargets: TransitionTarget[],
): TransitionFailure {
  return {
    allowed: false,
    reason: "INVALID_TRANSITION",
    httpStatus: 409,
    message: `A request cannot move from ${request.status} to ${target}.`,
    allowedTargets,
  };
}

function roleNotAllowed(
  target: TransitionTarget,
  role: Role,
  allowedTargets: TransitionTarget[],
): TransitionFailure {
  const message =
    target === "Approved" || target === "Rejected"
      ? "Only a Reviewer can approve or reject requests."
      : `Only a Creator can submit or cancel requests. A ${role} cannot perform this action.`;

  return {
    allowed: false,
    reason: "ROLE_NOT_ALLOWED",
    httpStatus: 403,
    message,
    allowedTargets,
  };
}

export function isTerminalStatus(status: RequestStatus): boolean {
  return ALLOWED_TRANSITIONS[status].length === 0;
}
