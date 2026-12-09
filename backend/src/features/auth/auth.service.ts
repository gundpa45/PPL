import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../../config/env.js";
import {
  createSession,
  createUserAndSession,
  deleteSession,
  findUserByEmail,
} from "./auth.repository.js";
import type { User } from "./auth.types.js";
import type { Credentials } from "./auth.validation.js";

const BCRYPT_ROUNDS = 12;
const DUMMY_PASSWORD_HASH = "$2b$12$8Dj2PA91XBA4AED3A2fuOeplvCNYtB3LUi..tMfrCMsPU3jECgHVq";

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export interface AuthResult {
  user: User;
  token: string;
  expiresAt: Date;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

function sessionExpiry(): Date {
  return new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export async function register(credentials: Credentials): Promise<AuthResult> {
  const passwordHash = await bcrypt.hash(credentials.password, BCRYPT_ROUNDS);
  const token = newSessionToken();
  const expiresAt = sessionExpiry();

  try {
    const user = await createUserAndSession(
      credentials.email,
      passwordHash,
      hashToken(token),
      expiresAt,
    );
    return { user, token, expiresAt };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AuthError("An account with this email already exists", 409, "EMAIL_IN_USE");
    }
    throw error;
  }
}

export async function login(credentials: Credentials): Promise<AuthResult> {
  const userRecord = await findUserByEmail(credentials.email);
  const passwordMatches = userRecord
    ? await bcrypt.compare(credentials.password, userRecord.password_hash)
    : await bcrypt.compare(credentials.password, DUMMY_PASSWORD_HASH);

  if (!userRecord || !passwordMatches) {
    throw new AuthError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  const token = newSessionToken();
  const expiresAt = sessionExpiry();
  await createSession(userRecord.id, hashToken(token), expiresAt);
  return {
    user: { id: userRecord.id, email: userRecord.email, createdAt: userRecord.created_at },
    token,
    expiresAt,
  };
}

export async function logout(token: string): Promise<void> {
  await deleteSession(hashToken(token));
}

export function digestSessionToken(token: string): string {
  return hashToken(token);
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}
