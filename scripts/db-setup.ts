/**
 * Prepares a Neon Postgres database for Vouch.
 *
 *   npm run db:setup
 *
 * - Loads DATABASE_URL from the shell, .env.local, or .env.
 * - Applies db/schema.sql (idempotent: CREATE ... IF NOT EXISTS).
 * - Seeds the demo identities and starter requests. Existing rows are kept:
 *   users are upserted to the canonical demo profile, requests are inserted
 *   only when their seed id is missing, so re-running never overwrites edits.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

import { SEED_USERS, createSeedRequests } from "../src/lib/seed";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");

config({ path: [path.join(projectRoot, ".env.local"), path.join(projectRoot, ".env")], quiet: true });

function splitSqlStatements(sql: string): string[] {
  const withoutComments = sql
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n");

  return withoutComments
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error(
      "DATABASE_URL is not set. Add it to .env.local or the shell environment, then run `npm run db:setup` again.",
    );
    process.exit(1);
  }

  const sql = neon(connectionString);
  const schemaPath = path.join(projectRoot, "db", "schema.sql");
  const schema = await readFile(schemaPath, "utf8");
  const statements = splitSqlStatements(schema);

  console.log(`Applying ${statements.length} schema statements from db/schema.sql...`);
  for (const statement of statements) {
    await sql.query(statement);
  }
  console.log("Schema ready.");

  for (const user of SEED_USERS) {
    await sql.query(
      `INSERT INTO users (id, name, role, title)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE
       SET name = EXCLUDED.name, role = EXCLUDED.role, title = EXCLUDED.title`,
      [user.id, user.name, user.role, user.title],
    );
  }
  console.log(`Seeded ${SEED_USERS.length} demo identities.`);

  const seedRequests = createSeedRequests(new Date());
  let inserted = 0;
  for (const request of seedRequests) {
    const rows = (await sql.query(
      `INSERT INTO requests (
         id, title, description, status, created_by, created_at, updated_at,
         submitted_at, reviewed_at, reviewed_by, review_note
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [
        request.id,
        request.title,
        request.description,
        request.status,
        request.createdBy,
        request.createdAt,
        request.updatedAt,
        request.submittedAt,
        request.reviewedAt,
        request.reviewedBy,
        request.reviewNote,
      ],
    )) as unknown as Array<{ id: string }>;
    if (rows.length > 0) inserted += 1;
  }

  const kept = seedRequests.length - inserted;
  console.log(
    `Seeded ${inserted} starter requests${kept > 0 ? ` (kept ${kept} existing rows untouched)` : ""}.`,
  );
  console.log("Done. Start the app with DATABASE_URL set to use Postgres.");
}

main().catch((error: unknown) => {
  console.error("Database setup failed:", error);
  process.exit(1);
});
