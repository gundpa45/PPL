import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDirectPool } from "../src/db/pool.js";

function resolveMigrationsDirectory(): string {
  const directCandidate = fileURLToPath(new URL("../migrations/", import.meta.url));
  if (existsSync(directCandidate)) return directCandidate;
  // When running compiled output (dist/scripts/migrate.js), migrations live two levels up
  return fileURLToPath(new URL("../../migrations/", import.meta.url));
}

const migrationsDirectory = resolveMigrationsDirectory();
const MIGRATION_LOCK_KEY = 88421001;

function sha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

async function migrate(): Promise<void> {
  const directPool = createDirectPool();
  const client = await directPool.connect();

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK_KEY]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        checksum TEXT,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await client.query(`
      ALTER TABLE schema_migrations
      ADD COLUMN IF NOT EXISTS checksum TEXT
    `);

    const files = (await readdir(migrationsDirectory))
      .filter((name) => name.endsWith(".sql"))
      .sort();

    for (const name of files) {
      const migrationSql = await readFile(path.join(migrationsDirectory, name), "utf8");
      const checksum = sha256(migrationSql);

      const existing = await client.query<{ checksum: string | null }>(
        "SELECT checksum FROM schema_migrations WHERE name = $1",
        [name],
      );

      if (existing.rowCount && existing.rowCount > 0) {
        const storedChecksum = existing.rows[0]?.checksum;
        if (storedChecksum && storedChecksum !== checksum) {
          throw new Error(
            `Migration checksum mismatch for ${name}: expected ${storedChecksum}, got ${checksum}`,
          );
        }
        if (!storedChecksum) {
          await client.query(
            "UPDATE schema_migrations SET checksum = $2 WHERE name = $1",
            [name, checksum],
          );
        }
        continue;
      }

      await client.query(migrationSql);
      await client.query(
        "INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)",
        [name, checksum],
      );
      console.info(`Applied migration: ${name}`);
    }

    await client.query("COMMIT");
    console.info("All database migrations are up to date.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await directPool.end();
  }
}

migrate().catch((error: unknown) => {
  console.error("Database migration failed", error);
  process.exitCode = 1;
});
