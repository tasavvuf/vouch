import type {
  RequestFilters,
  RequestRecord,
  RequestStatus,
  TransitionTarget,
  User,
} from "@/lib/domain";

export interface NewRequestRecord {
  id: string;
  title: string;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DraftPatch {
  title?: string;
  description?: string;
  updatedAt: string;
}

export interface TransitionPatch {
  status: TransitionTarget;
  updatedAt: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string | null;
}

export interface RepositoryListFilters extends RequestFilters {
  /** When set, restricts results to requests created by this user. */
  createdBy?: string;
}

/**
 * Persistence contract. Route handlers and services depend only on this
 * interface; swapping in-memory storage for Postgres changes nothing above it.
 */
export interface VouchRepository {
  listUsers(): Promise<User[]>;
  findUserById(id: string): Promise<User | null>;

  listRequests(filters: RepositoryListFilters): Promise<RequestRecord[]>;
  findRequestById(id: string): Promise<RequestRecord | null>;
  createRequest(input: NewRequestRecord): Promise<RequestRecord>;

  /**
   * Atomically updates a request only while it is still a Draft.
   * Returns null if the request does not exist or is no longer a Draft.
   */
  updateDraft(
    id: string,
    patch: DraftPatch,
  ): Promise<RequestRecord | null>;

  /**
   * Atomically moves a request only if its current status matches
   * `expectedFrom`. Returns null on any mismatch so callers can detect races.
   */
  applyTransition(
    id: string,
    expectedFrom: RequestStatus,
    patch: TransitionPatch,
  ): Promise<RequestRecord | null>;
}
