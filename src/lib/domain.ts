export const ROLES = ["Creator", "Reviewer"] as const;
export type Role = (typeof ROLES)[number];

export const REQUEST_STATUSES = [
  "Draft",
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** Statuses a request can be moved into through the transition endpoint. */
export const TRANSITION_TARGETS = [
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as const;
export type TransitionTarget = (typeof TRANSITION_TARGETS)[number];

export interface User {
  id: string;
  name: string;
  role: Role;
  title: string;
}

export interface RequestRecord {
  id: string;
  title: string;
  description: string;
  status: RequestStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
}

/** Request shape returned by the API, with people resolved for display. */
export interface RequestDTO extends RequestRecord {
  creator: User;
  reviewer: User | null;
}

export interface RequestFilters {
  status?: RequestStatus;
  q?: string;
}

export interface CreateRequestInput {
  title: string;
  description: string;
}

export interface UpdateDraftInput {
  title?: string;
  description?: string;
}

export interface TransitionInput {
  to: TransitionTarget;
  note?: string;
}
