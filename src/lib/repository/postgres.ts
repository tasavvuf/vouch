import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

import type { RequestRecord, RequestStatus, User } from "@/lib/domain";

import type {
  DraftPatch,
  NewRequestRecord,
  RepositoryListFilters,
  TransitionPatch,
  VouchRepository,
} from "./types";

type Sql = NeonQueryFunction<false, false>;

interface UserRow {
  id: string;
  name: string;
  role: User["role"];
  title: string;
}

interface RequestRow {
  id: string;
  title: string;
  description: string;
  status: RequestStatus;
  created_by: string;
  created_at: string | Date;
  updated_at: string | Date;
  submitted_at: string | Date | null;
  reviewed_at: string | Date | null;
  reviewed_by: string | null;
  review_note: string | null;
}

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toIsoOrNull(value: string | Date | null): string | null {
  return value === null ? null : toIso(value);
}

function mapUser(row: UserRow): User {
  return { id: row.id, name: row.name, role: row.role, title: row.title };
}

function mapRequest(row: RequestRow): RequestRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    createdBy: row.created_by,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    submittedAt: toIsoOrNull(row.submitted_at),
    reviewedAt: toIsoOrNull(row.reviewed_at),
    reviewedBy: row.reviewed_by,
    reviewNote: row.review_note,
  };
}

/**
 * Neon Postgres adapter. Every state-changing statement is conditional on the
 * expected status inside the UPDATE itself, which makes transitions atomic
 * even when several serverless instances handle requests concurrently.
 */
export class PostgresRepository implements VouchRepository {
  constructor(private readonly sql: Sql) {}

  async listUsers(): Promise<User[]> {
    const rows = (await this.sql.query(
      "SELECT id, name, role, title FROM users ORDER BY CASE role WHEN 'Creator' THEN 0 ELSE 1 END, name ASC",
    )) as unknown as UserRow[];
    return rows.map(mapUser);
  }

  async findUserById(id: string): Promise<User | null> {
    const rows = (await this.sql.query(
      "SELECT id, name, role, title FROM users WHERE id = $1",
      [id],
    )) as unknown as UserRow[];
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async listRequests(
    filters: RepositoryListFilters = {},
  ): Promise<RequestRecord[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.createdBy) {
      params.push(filters.createdBy);
      conditions.push(`created_by = $${params.length}`);
    }
    if (filters.status) {
      params.push(filters.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filters.q?.trim()) {
      params.push(`%${filters.q.trim()}%`);
      conditions.push(
        `(title ILIKE $${params.length} OR description ILIKE $${params.length})`,
      );
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = (await this.sql.query(
      `SELECT * FROM requests ${where} ORDER BY updated_at DESC, id ASC`,
      params,
    )) as unknown as RequestRow[];

    return rows.map(mapRequest);
  }

  async findRequestById(id: string): Promise<RequestRecord | null> {
    const rows = (await this.sql.query(
      "SELECT * FROM requests WHERE id = $1",
      [id],
    )) as unknown as RequestRow[];
    return rows[0] ? mapRequest(rows[0]) : null;
  }

  async createRequest(input: NewRequestRecord): Promise<RequestRecord> {
    const rows = (await this.sql.query(
      `INSERT INTO requests (id, title, description, status, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, 'Draft', $4, $5, $6)
       RETURNING *`,
      [
        input.id,
        input.title,
        input.description,
        input.createdBy,
        input.createdAt,
        input.updatedAt,
      ],
    )) as unknown as RequestRow[];
    return mapRequest(rows[0]);
  }

  async updateDraft(
    id: string,
    patch: DraftPatch,
  ): Promise<RequestRecord | null> {
    const assignments: string[] = ["updated_at = $2"];
    const params: unknown[] = [id, patch.updatedAt];

    if (patch.title !== undefined) {
      params.push(patch.title);
      assignments.push(`title = $${params.length}`);
    }
    if (patch.description !== undefined) {
      params.push(patch.description);
      assignments.push(`description = $${params.length}`);
    }

    const rows = (await this.sql.query(
      `UPDATE requests
       SET ${assignments.join(", ")}
       WHERE id = $1 AND status = 'Draft'
       RETURNING *`,
      params,
    )) as unknown as RequestRow[];
    return rows[0] ? mapRequest(rows[0]) : null;
  }

  async applyTransition(
    id: string,
    expectedFrom: RequestStatus,
    patch: TransitionPatch,
  ): Promise<RequestRecord | null> {
    const assignments: string[] = ["status = $3", "updated_at = $4"];
    const params: unknown[] = [id, expectedFrom, patch.status, patch.updatedAt];

    if (patch.submittedAt !== undefined) {
      params.push(patch.submittedAt);
      assignments.push(`submitted_at = $${params.length}`);
    }
    if (patch.reviewedAt !== undefined) {
      params.push(patch.reviewedAt);
      assignments.push(`reviewed_at = $${params.length}`);
    }
    if (patch.reviewedBy !== undefined) {
      params.push(patch.reviewedBy);
      assignments.push(`reviewed_by = $${params.length}`);
    }
    if (patch.reviewNote !== undefined) {
      params.push(patch.reviewNote);
      assignments.push(`review_note = $${params.length}`);
    }

    const rows = (await this.sql.query(
      `UPDATE requests
       SET ${assignments.join(", ")}
       WHERE id = $1 AND status = $2
       RETURNING *`,
      params,
    )) as unknown as RequestRow[];
    return rows[0] ? mapRequest(rows[0]) : null;
  }
}

export function createPostgresRepository(connectionString: string): PostgresRepository {
  return new PostgresRepository(neon(connectionString));
}

export type { Sql as NeonSql };
