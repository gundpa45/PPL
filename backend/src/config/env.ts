import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

function findCandidateEnvFiles(): string[] {
  const seen = new Set<string>();
  const orderedPaths: string[] = [];

  const pushIfExists = (filePath: string) => {
    const resolved = path.resolve(filePath);
    if (!seen.has(resolved) && existsSync(resolved)) {
      seen.add(resolved);
      orderedPaths.push(resolved);
    }
  };

  // Search from current directory and module ancestry (handles src/, dist/, backend/, and repo root)
  const anchors = [process.cwd(), path.dirname(fileURLToPath(import.meta.url))];
  for (const startDir of anchors) {
    let current = startDir;
    for (let depth = 0; depth < 5; depth++) {
      pushIfExists(path.join(current, ".env.local"));
      pushIfExists(path.join(current, ".env"));
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }

  return orderedPaths;
}

for (const envPath of findCandidateEnvFiles()) {
  dotenv.config({ path: envPath, override: false });
}

const booleanFlag = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((value) => value === true || value === "true" || value === "1");

const rawEnv = {
  ...process.env,
  DATABASE_URL:
    process.env.DATABASE_URL ??
    (process.env.NODE_ENV === "test"
      ? "postgresql://postgres:postgres@localhost:5432/talentedge_production_test"
      : undefined),
  LOG_LEVEL:
    process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "test" ? "silent" : undefined),
  ALLOW_PUBLIC_REGISTRATION:
    process.env.ALLOW_PUBLIC_REGISTRATION ??
    (process.env.NODE_ENV === "production" ? "false" : "true"),
  ENABLE_API_DOCS:
    process.env.ENABLE_API_DOCS ??
    (process.env.NODE_ENV === "production" ? "false" : "true"),
};

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url("DATABASE_URL must be a valid PostgreSQL connection URL"),
  DATABASE_URL_UNPOOLED: z.string().url("DATABASE_URL_UNPOOLED must be a valid PostgreSQL URL").optional(),
  NEON_BRANCH: z.string().trim().min(1).optional(),
  NEON_BRANCH_ID: z.string().trim().min(1).optional(),
  PG_POOL_MAX: z.coerce.number().int().min(2).max(100).default(15),
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:5173")
    .transform((raw) =>
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .refine((origins) => origins.length > 0 && origins.every((o) => /^https?:\/\/.+/.test(o)), {
      message: "CORS_ORIGIN must contain one or more valid http(s) origins",
    }),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  RATE_LIMIT_MAX: z.coerce.number().int().min(10).max(10_000).default(300),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  TRUST_PROXY: booleanFlag.default(false),
  DB_SSL: booleanFlag.default(false),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  ALLOW_PUBLIC_REGISTRATION: booleanFlag.default(true),
  ENABLE_API_DOCS: booleanFlag.default(true),
});

const parsed = envSchema.safeParse(rawEnv);
if (!parsed.success) {
  console.error("Invalid environment configuration", parsed.error.flatten().fieldErrors);
  throw new Error("Environment configuration is invalid");
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
