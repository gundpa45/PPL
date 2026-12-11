import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../../config/env.js";
import { ConflictError, ForbiddenError, UnauthorizedError } from "../../errors/app-error.js";
import { isPgError } from "../../db/errors.js";
import {
  createSession,
  createUserAndSession,
  findUserByEmail,
  listRoleDefinitions,
  revokeSession,
} from "./auth.repository.js";
import type { AuthResult, RoleDefinitionDto } from "./auth.types.js";
import type { LoginInput, RegisterInput } from "./auth.validation.js";

const BCRYPT_ROUNDS = 12;
const DUMMY_PASSWORD_HASH = "$2b$12$8Dj2PA91XBA4AED3A2fuOeplvCNYtB3LUi..tMfrCMsPU3jECgHVq";

export function digestSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

function sessionExpiry(): Date {
  return new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export async function registerUser(
  input: RegisterInput,
  meta?: { ipAddress?: string; userAgent?: string },
): Promise<AuthResult> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const token = newSessionToken();
  const expiresAt = sessionExpiry();

  try {
    const createParams: Parameters<typeof createUserAndSession>[0] = {
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      tokenHash: digestSessionToken(token),
      expiresAt,
    };
    if (input.employeeCode !== undefined) createParams.employeeCode = input.employeeCode;
    if (input.department !== undefined) createParams.department = input.department;
    if (meta?.ipAddress !== undefined) createParams.ipAddress = meta.ipAddress;
    if (meta?.userAgent !== undefined) createParams.userAgent = meta.userAgent;

    const user = await createUserAndSession(createParams);
    return { user, token, expiresAt };
  } catch (error) {
    if (isPgError(error) && error.code === "23505") {
      throw new ConflictError("An account with this email or employee code already exists", "EMAIL_IN_USE");
    }
    throw error;
  }
}

export async function loginUser(
  input: LoginInput,
  meta?: { ipAddress?: string; userAgent?: string },
): Promise<AuthResult> {
  const userRecord = await findUserByEmail(input.email);
  const passwordMatches = userRecord
    ? await bcrypt.compare(input.password, userRecord.password_hash)
    : await bcrypt.compare(input.password, DUMMY_PASSWORD_HASH);

  if (!userRecord || !passwordMatches) {
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }
  if (!userRecord.is_active) {
    throw new ForbiddenError("This user account has been deactivated", "ACCOUNT_DISABLED");
  }

  const token = newSessionToken();
  const expiresAt = sessionExpiry();
  const sessionParams: Parameters<typeof createSession>[0] = {
    userId: userRecord.id,
    tokenHash: digestSessionToken(token),
    expiresAt,
  };
  if (meta?.ipAddress !== undefined) sessionParams.ipAddress = meta.ipAddress;
  if (meta?.userAgent !== undefined) sessionParams.userAgent = meta.userAgent;

  await createSession(sessionParams);

  return {
    user: {
      id: userRecord.id,
      employeeCode: userRecord.employee_code,
      email: userRecord.email,
      name: userRecord.full_name,
      initials: userRecord.initials,
      role: userRecord.role_code,
      roleLabel: userRecord.role_label,
      department: userRecord.department,
      permissions: userRecord.permissions ?? [],
      createdAt: userRecord.created_at.toISOString(),
    },
    token,
    expiresAt,
  };
}

export async function logoutUser(token: string): Promise<void> {
  await revokeSession(digestSessionToken(token));
}

export async function getRolesCatalog(): Promise<RoleDefinitionDto[]> {
  return listRoleDefinitions();
}
