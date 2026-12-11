import type { PoolClient } from "pg";
import { pool } from "./pool.js";
import { mapPgErrorToAppError } from "./errors.js";

export type IsolationLevel = "READ COMMITTED" | "REPEATABLE READ" | "SERIALIZABLE";

export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
  isolationLevel: IsolationLevel = "READ COMMITTED",
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query(`BEGIN ISOLATION LEVEL ${isolationLevel}`);
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors after failed connection/query
    }
    const mapped = mapPgErrorToAppError(error);
    if (mapped) {
      throw mapped;
    }
    throw error;
  } finally {
    client.release();
  }
}
