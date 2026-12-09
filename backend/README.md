# TypeScript / Express / PostgreSQL backend

Backend-only starter API with session-based authentication. Sessions use cryptographically random opaque tokens; only SHA-256 token digests are persisted in PostgreSQL. Passwords are hashed with bcrypt. This is a security-conscious baseline, not a guarantee of immunity from vulnerabilities.

## Requirements

- Node.js 22.18 or newer
- PostgreSQL 13 or newer

## Getting started

1. Install dependencies: `npm install`
2. Create a PostgreSQL database (for example `app_db`).
3. Copy `.env.example` to `.env` and set `DATABASE_URL` and `CORS_ORIGIN`.
4. Apply migrations: `npm run db:migrate`
5. Start the development server: `npm run dev`

The API listens on `http://localhost:4000` by default. `GET /health` checks process availability.

## Authentication API

- `POST /api/auth/register` — JSON `{ "email": "...", "password": "at least 12 characters" }`; creates an account and session.
- `POST /api/auth/login` — same JSON shape; creates a session.
- `POST /api/auth/logout` — revokes the current session.
- `GET /api/auth/me` — returns the authenticated user.

The session is set as an HttpOnly, SameSite=Lax cookie scoped to `/api/auth`; production additionally sets Secure. Browser clients must use credentialed requests and the exact `CORS_ORIGIN` configured on the backend. Unsafe requests from a different browser origin are rejected.

## Folder structure

```text
migrations/                  PostgreSQL SQL migrations
scripts/                     Migration runner
src/
  config/                    Environment validation
  db/                        PostgreSQL connection pool
  features/auth/             Auth routes, validation, service, repository
  middleware/                Request validation and error handling
  types/                     Express request type extensions
  utils/                     Logger
  app.ts                     Express middleware and route composition
  server.ts                  HTTP startup and graceful shutdown
```

## Security notes

- Keep `.env` and database credentials out of version control; use a secret manager in deployments.
- Terminate TLS at a trusted proxy and set `NODE_ENV=production`. If deployed behind a proxy, configure Express `trust proxy` to match only your trusted proxy topology before relying on IP-based rate limits.
- Use a narrowly scoped PostgreSQL role and managed backups; restrict database network access.
- The included in-memory rate limiter is process-local. Use a shared store (such as Redis) when running multiple instances.
- Configure monitoring, log retention, dependency updates, and periodic review before production deployment.
