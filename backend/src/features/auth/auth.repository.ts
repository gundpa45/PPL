import type { PoolClient } from "pg";
import { pool } from "../../db/pool.js";
import { withTransaction } from "../../db/transaction.js";
import type { AuthenticatedUser, ProductionPermission } from "../../types/domain.js";
import type { RoleDefinitionDto, UserWithRoleRow } from "./auth.types.js";

function mapRowToAuthenticatedUser(row: Omit<UserWithRoleRow, "password_hash">): AuthenticatedUser {
  return {
    id: row.id,
    employeeCode: row.employee_code,
    email: row.email,
    name: row.full_name,
    initials: row.initials,
    role: row.role_code,
    roleLabel: row.role_label,
    department: row.department,
    permissions: row.permissions ?? [],
    createdAt: row.created_at.toISOString(),
  };
}

function deriveInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EU";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export async function createUserAndSession(params: {
  email: string;
  passwordHash: string;
  fullName: string;
  employeeCode?: string;
  department?: string;
  tokenHash: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}): Promise<AuthenticatedUser> {
  return withTransaction(async (client) => {
    const initials = deriveInitials(params.fullName);
    const department = params.department ?? "Manufacturing Floor";

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO users (employee_code, email, password_hash, full_name, initials, role_code, department)
       VALUES ($1, $2, $3, $4, $5, 'OPERATOR', $6)
       RETURNING id`,
      [params.employeeCode ?? null, params.email, params.passwordHash, params.fullName, initials, department],
    );

    const userId = inserted.rows[0]?.id;
    if (!userId) {
      throw new Error("User insert returned no row");
    }

    await insertSession(client, userId, params.tokenHash, params.expiresAt, params.ipAddress, params.userAgent);

    const hydrated = await findUserWithPermissionsById(client, userId);
    if (!hydrated) {
      throw new Error("Created user could not be loaded");
    }
    return mapRowToAuthenticatedUser(hydrated);
  });
}

export async function findUserByEmail(email: string): Promise<UserWithRoleRow | undefined> {
  const result = await pool.query<UserWithRoleRow>(
    `SELECT
       u.id,
       u.employee_code,
       u.email,
       u.password_hash,
       u.full_name,
       u.initials,
       u.role_code,
       r.label AS role_label,
       u.department,
       u.is_active,
       u.created_at,
       COALESCE(
         ARRAY_AGG(rp.permission_code ORDER BY rp.permission_code)
         FILTER (WHERE rp.permission_code IS NOT NULL),
         '{}'::text[]
       ) AS permissions
     FROM users u
     JOIN roles r ON r.code = u.role_code
     LEFT JOIN role_permissions rp ON rp.role_code = u.role_code
     WHERE u.email = $1
     GROUP BY u.id, r.label`,
    [email],
  );
  return result.rows[0];
}

export async function createSession(params: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}): Promise<void> {
  await withTransaction(async (client) => {
    await insertSession(
      client,
      params.userId,
      params.tokenHash,
      params.expiresAt,
      params.ipAddress,
      params.userAgent,
    );
    await client.query("UPDATE users SET last_login_at = NOW() WHERE id = $1", [params.userId]);
  });
}

export async function findUserBySession(tokenHash: string): Promise<AuthenticatedUser | undefined> {
  const result = await pool.query<Omit<UserWithRoleRow, "password_hash">>(
    `SELECT
       u.id,
       u.employee_code,
       u.email,
       u.full_name,
       u.initials,
       u.role_code,
       r.label AS role_label,
       u.department,
       u.is_active,
       u.created_at,
       COALESCE(
         ARRAY_AGG(rp.permission_code ORDER BY rp.permission_code)
         FILTER (WHERE rp.permission_code IS NOT NULL),
         '{}'::text[]
       ) AS permissions
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN roles r ON r.code = u.role_code
     LEFT JOIN role_permissions rp ON rp.role_code = u.role_code
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND u.is_active = TRUE
     GROUP BY u.id, r.label`,
    [tokenHash],
  );
  const row = result.rows[0];
  return row ? mapRowToAuthenticatedUser(row) : undefined;
}

export async function revokeSession(tokenHash: string): Promise<void> {
  await pool.query(
    "UPDATE sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL",
    [tokenHash],
  );
}

export async function listRoleDefinitions(): Promise<RoleDefinitionDto[]> {
  const result = await pool.query<{
    code: RoleDefinitionDto["role"];
    label: string;
    department: string;
    summary: string;
    permissions: ProductionPermission[];
  }>(
    `SELECT
       r.code,
       r.label,
       r.department,
       r.summary,
       COALESCE(
         ARRAY_AGG(rp.permission_code ORDER BY rp.permission_code)
         FILTER (WHERE rp.permission_code IS NOT NULL),
         '{}'::text[]
       ) AS permissions
     FROM roles r
     LEFT JOIN role_permissions rp ON rp.role_code = r.code
     GROUP BY r.code
     ORDER BY r.code`,
  );

  return result.rows.map((row) => ({
    role: row.code,
    label: row.label,
    department: row.department,
    summary: row.summary,
    permissions: row.permissions,
  }));
}

async function findUserWithPermissionsById(
  client: PoolClient,
  userId: string,
): Promise<Omit<UserWithRoleRow, "password_hash"> | undefined> {
  const result = await client.query<Omit<UserWithRoleRow, "password_hash">>(
    `SELECT
       u.id,
       u.employee_code,
       u.email,
       u.full_name,
       u.initials,
       u.role_code,
       r.label AS role_label,
       u.department,
       u.is_active,
       u.created_at,
       COALESCE(
         ARRAY_AGG(rp.permission_code ORDER BY rp.permission_code)
         FILTER (WHERE rp.permission_code IS NOT NULL),
         '{}'::text[]
       ) AS permissions
     FROM users u
     JOIN roles r ON r.code = u.role_code
     LEFT JOIN role_permissions rp ON rp.role_code = u.role_code
     WHERE u.id = $1
     GROUP BY u.id, r.label`,
    [userId],
  );
  return result.rows[0];
}

async function insertSession(
  client: PoolClient,
  userId: string,
  tokenHash: string,
  expiresAt: Date,
  ipAddress?: string,
  userAgent?: string,
): Promise<void> {
  await client.query("DELETE FROM sessions WHERE expires_at <= NOW() OR revoked_at IS NOT NULL");
  await client.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, ip_address, user_agent)
     VALUES ($1, $2, $3, $4::inet, $5)`,
    [userId, tokenHash, expiresAt, ipAddress ?? null, userAgent ?? null],
  );
}
