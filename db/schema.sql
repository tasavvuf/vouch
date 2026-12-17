-- Vouch database schema (Neon Postgres).
-- Safe to run repeatedly: tables, indexes, and constraints are only created
-- when missing, and existing rows are never dropped.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Creator', 'Reviewer')),
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 1 AND 2000),
  status TEXT NOT NULL CHECK (
    status IN ('Draft', 'Submitted', 'Approved', 'Rejected', 'Cancelled')
  ),
  created_by TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT REFERENCES users (id) ON DELETE RESTRICT,
  review_note TEXT CHECK (
    review_note IS NULL OR char_length(review_note) <= 500
  ),
  CONSTRAINT requests_review_fields_match_status CHECK (
    (
      status IN ('Approved', 'Rejected')
      AND reviewed_at IS NOT NULL
      AND reviewed_by IS NOT NULL
    )
    OR (
      status NOT IN ('Approved', 'Rejected')
      AND reviewed_at IS NULL
      AND reviewed_by IS NULL
      AND review_note IS NULL
    )
  ),
  CONSTRAINT requests_submitted_after_created CHECK (
    submitted_at IS NULL OR submitted_at >= created_at
  )
);

CREATE INDEX IF NOT EXISTS requests_status_idx ON requests (status);
CREATE INDEX IF NOT EXISTS requests_created_by_idx ON requests (created_by);
CREATE INDEX IF NOT EXISTS requests_updated_at_idx ON requests (updated_at DESC);
