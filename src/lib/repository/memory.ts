import type { RequestRecord, User } from "@/lib/domain";
import { SEED_USERS, createSeedRequests } from "@/lib/seed";

import type {
  DraftPatch,
  NewRequestRecord,
  RepositoryListFilters,
  TransitionPatch,
  VouchRepository,
} from "./types";

interface MemoryStore {
  users: User[];
  requests: Map<string, RequestRecord>;
}

function createSeededStore(): MemoryStore {
  const requests = new Map<string, RequestRecord>();
  for (const request of createSeedRequests()) {
    requests.set(request.id, request);
  }
  return {
    users: SEED_USERS.map((user) => ({ ...user })),
    requests,
  };
}

/**
 * Zero-infrastructure adapter for local development and tests. Reads return
 * copies so callers cannot mutate stored state by accident.
 */
export class MemoryRepository implements VouchRepository {
  private readonly store: MemoryStore;

  constructor(store: MemoryStore = createSeededStore()) {
    this.store = store;
  }

  async listUsers(): Promise<User[]> {
    return this.store.users.map((user) => ({ ...user }));
  }

  async findUserById(id: string): Promise<User | null> {
    const user = this.store.users.find((candidate) => candidate.id === id);
    return user ? { ...user } : null;
  }

  async listRequests(
    filters: RepositoryListFilters = {},
  ): Promise<RequestRecord[]> {
    const query = filters.q?.trim().toLowerCase();

    return [...this.store.requests.values()]
      .filter((request) => {
        if (filters.createdBy && request.createdBy !== filters.createdBy) {
          return false;
        }
        if (filters.status && request.status !== filters.status) {
          return false;
        }
        if (
          query &&
          !request.title.toLowerCase().includes(query) &&
          !request.description.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .sort(compareByUpdatedDesc)
      .map((request) => ({ ...request }));
  }

  async findRequestById(id: string): Promise<RequestRecord | null> {
    const request = this.store.requests.get(id);
    return request ? { ...request } : null;
  }

  async createRequest(input: NewRequestRecord): Promise<RequestRecord> {
    if (this.store.requests.has(input.id)) {
      throw new Error(`Request ${input.id} already exists.`);
    }

    const record: RequestRecord = {
      ...input,
      status: "Draft",
      submittedAt: null,
      reviewedAt: null,
      reviewedBy: null,
      reviewNote: null,
    };
    this.store.requests.set(record.id, record);
    return { ...record };
  }

  async updateDraft(
    id: string,
    patch: DraftPatch,
  ): Promise<RequestRecord | null> {
    const existing = this.store.requests.get(id);
    if (!existing || existing.status !== "Draft") {
      return null;
    }

    const updated: RequestRecord = {
      ...existing,
      title: patch.title ?? existing.title,
      description: patch.description ?? existing.description,
      updatedAt: patch.updatedAt,
    };
    this.store.requests.set(id, updated);
    return { ...updated };
  }

  async applyTransition(
    id: string,
    expectedFrom: RequestRecord["status"],
    patch: TransitionPatch,
  ): Promise<RequestRecord | null> {
    const existing = this.store.requests.get(id);
    if (!existing || existing.status !== expectedFrom) {
      return null;
    }

    const updated: RequestRecord = {
      ...existing,
      status: patch.status,
      updatedAt: patch.updatedAt,
      submittedAt: patch.submittedAt ?? existing.submittedAt,
      reviewedAt:
        patch.reviewedAt !== undefined ? patch.reviewedAt : existing.reviewedAt,
      reviewedBy:
        patch.reviewedBy !== undefined ? patch.reviewedBy : existing.reviewedBy,
      reviewNote:
        patch.reviewNote !== undefined ? patch.reviewNote : existing.reviewNote,
    };
    this.store.requests.set(id, updated);
    return { ...updated };
  }
}

function compareByUpdatedDesc(a: RequestRecord, b: RequestRecord): number {
  const byUpdated = b.updatedAt.localeCompare(a.updatedAt);
  return byUpdated !== 0 ? byUpdated : a.id.localeCompare(b.id);
}

const globalStore = globalThis as typeof globalThis & {
  __vouchMemoryRepository?: MemoryRepository;
};

/** Process-wide singleton so Next.js dev hot reloads keep in-memory state. */
export function getMemoryRepository(): MemoryRepository {
  if (!globalStore.__vouchMemoryRepository) {
    globalStore.__vouchMemoryRepository = new MemoryRepository();
  }
  return globalStore.__vouchMemoryRepository;
}
