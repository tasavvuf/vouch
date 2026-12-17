import type {
  CreateRequestInput,
  RequestDTO,
  RequestFilters,
  TransitionInput,
  UpdateDraftInput,
  User,
} from "@/lib/domain";

export type StorageMode = "postgres" | "memory";

export interface SessionInfo {
  user: User;
  storage: StorageMode;
}

/** GET /api/session returns `user: null` when no cookie has been issued yet. */
export interface SessionState {
  user: User | null;
  storage: StorageMode;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    status: number,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
  }

  /** Maps validation issues from the API envelope to `{ field: message }`. */
  fieldErrors(): Record<string, string> {
    const issues = this.details?.issues;
    const fields: Record<string, string> = {};
    if (!Array.isArray(issues)) return fields;

    for (const issue of issues) {
      if (
        issue &&
        typeof issue === "object" &&
        "path" in issue &&
        "message" in issue &&
        typeof issue.message === "string"
      ) {
        const path = String(issue.path ?? "");
        if (path && !(path in fields)) {
          fields[path] = issue.message;
        }
      }
    }
    return fields;
  }
}

interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiClientError(
      "NETWORK_ERROR",
      0,
      "Unable to reach the server. Check your connection and try again.",
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Handled below as an unexpected response.
  }

  if (!response.ok) {
    const envelope = payload as ApiErrorEnvelope | null;
    throw new ApiClientError(
      envelope?.error?.code ?? "UNKNOWN_ERROR",
      response.status,
      envelope?.error?.message ?? "The request could not be completed.",
      envelope?.error?.details,
    );
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    !("data" in payload)
  ) {
    throw new ApiClientError(
      "UNKNOWN_ERROR",
      response.status,
      "The server returned an unexpected response.",
    );
  }

  return (payload as { data: T }).data;
}

function toQueryString(filters: RequestFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const api = {
  getUsers: () => apiFetch<User[]>("/api/users"),

  getSession: () => apiFetch<SessionState>("/api/session"),

  switchSession: (userId: string) =>
    apiFetch<SessionInfo>("/api/session", {
      method: "POST",
      body: JSON.stringify({ userId }),
    }),

  getRequests: (filters: RequestFilters = {}) =>
    apiFetch<RequestDTO[]>(`/api/requests${toQueryString(filters)}`),

  getRequest: (id: string) =>
    apiFetch<RequestDTO>(`/api/requests/${encodeURIComponent(id)}`),

  createRequest: (input: CreateRequestInput) =>
    apiFetch<RequestDTO>("/api/requests", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  updateDraft: (id: string, input: UpdateDraftInput) =>
    apiFetch<RequestDTO>(`/api/requests/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),

  transitionRequest: (id: string, input: TransitionInput) =>
    apiFetch<RequestDTO>(
      `/api/requests/${encodeURIComponent(id)}/transition`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    ),
};

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Try again.";
}
