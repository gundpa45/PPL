import type { PoolClient } from "pg";
import { pool } from "../../db/pool.js";
import type { User } from "./auth.types.js";

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  created_at: Date;
}

interface SessionUserRow {
  id: string;
  email: string;
  created_at: Date;
}

function toUser(row: SessionUserRow): User {
  return { id: row.id, email: row.email, createdAt: row.created_at };
}

export async function createUserAndSession(
  email: string,
  passwordHash: string,
  tokenHash: string,
  expiresAt: Date,
): Promise<User> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<SessionUserRow>(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $2)
       RETURNING id, email, created_at`,
      [email, passwordHash],
    );
    const user = result.rows[0];
    if (!user) throw new Error("User insert returned no row");
    await insertSession(client, user.id, tokenHash, expiresAt);
    await client.query("COMMIT");
    return toUser(user);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findUserByEmail(email: string): Promise<UserRow | undefined> {
  const result = await pool.query<UserRow>(
    "SELECT id, email, password_hash, created_at FROM users WHERE email = $1",
    [email],
  );
  return result.rows[0];
}

export async function createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
  await pool.query("DELETE FROM sessions WHERE expires_at <= NOW()");
  await pool.query(
    "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [userId, tokenHash, expiresAt],
  );
}

export async function findUserBySession(tokenHash: string): Promise<User | undefined> {
  const result = await pool.query<SessionUserRow>(
    `SELECT users.id, users.email, users.created_at
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = $1 AND sessions.expires_at > NOW()`,
    [tokenHash],
  );
  const row = result.rows[0];
  return row ? toUser(row) : undefined;
}

export async function deleteSession(tokenHash: string): Promise<void> {
  await pool.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
}

async function insertSession(
  client: PoolClient,
  userId: string,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  await client.query("DELETE FROM sessions WHERE expires_at <= NOW()");
  await client.query(
    "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [userId, tokenHash, expiresAt],
  );
}
