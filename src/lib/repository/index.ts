import { getMemoryRepository } from "./memory";
import { createPostgresRepository } from "./postgres";
import type { VouchRepository } from "./types";

const globalRepositories = globalThis as typeof globalThis & {
  __vouchPostgresRepository?: VouchRepository;
};

/**
 * Selects the persistence adapter from the environment:
 * - DATABASE_URL present: Neon Postgres (used on Vercel).
 * - No DATABASE_URL: in-memory storage (zero setup for local use and tests).
 */
export function getRepository(): VouchRepository {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return getMemoryRepository();
  }

  if (!globalRepositories.__vouchPostgresRepository) {
    globalRepositories.__vouchPostgresRepository =
      createPostgresRepository(connectionString);
  }
  return globalRepositories.__vouchPostgresRepository;
}

export function isPersistentStorageConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}
