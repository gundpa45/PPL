import pg from "pg";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

function normalizeNeonConnectionString(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.endsWith(".neon.tech")) {
      const mode = parsed.searchParams.get("sslmode");
      if (!mode || mode === "require" || mode === "prefer" || mode === "verify-ca") {
        parsed.searchParams.set("sslmode", "verify-full");
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function buildPoolConfig(rawUrl: string, maxConnections: number): pg.PoolConfig {
  const connectionString = normalizeNeonConnectionString(rawUrl);
  const requiresSsl =
    env.DB_SSL ||
    connectionString.includes("sslmode=") ||
    connectionString.includes("neon.tech");

  return {
    connectionString,
    max: maxConnections,
    idleTimeoutMillis: 30_000,
    // Allow sufficient time for Neon serverless scale-to-zero compute wakeups
    connectionTimeoutMillis: 15_000,
    ssl: requiresSsl ? { rejectUnauthorized: true } : undefined,
  };
}

/**
 * Pooled connection pool (uses Neon PgBouncer `-pooler` DATABASE_URL)
 * for application runtime queries and API request traffic.
 */
export const pool = new pg.Pool(buildPoolConfig(env.DATABASE_URL, env.PG_POOL_MAX));

pool.on("error", (error) => {
  logger.error({ err: error }, "Unexpected PostgreSQL pool error");
});

/**
 * Direct unpooled connection pool (uses DATABASE_URL_UNPOOLED when available)
 * for schema migrations, advisory locks, seed scripts, and session-level DDL.
 */
export function createDirectPool(): pg.Pool {
  const directUrl = env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL;
  const directPool = new pg.Pool(buildPoolConfig(directUrl, 3));
  directPool.on("error", (error) => {
    logger.error({ err: error }, "Unexpected direct PostgreSQL pool error");
  });
  return directPool;
}

export async function pingDatabase(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query("SELECT 1");
    return true;
  } finally {
    client.release();
  }
}
