# Auth service

Owns accounts and sessions. The API gateway forwards `/v1/auth/*`, `/v1/me` and `/v1/admin/users` here, and verifies the access tokens it issues with the shared `JWT_SECRET`. You can also call it directly on port 8081.

## Endpoints

| Method and path | Purpose |
|---|---|
| `POST /v1/auth/register` | Create a citizen and email a 6-digit code. No tokens yet. |
| `POST /v1/auth/verify-email` | `{email, code}` → `{token, refreshToken, expiresIn, user}` |
| `POST /v1/auth/resend-code` | New verification code (one per minute). Always 202. |
| `POST /v1/auth/login` | `{email, password}` → tokens. 403 `EMAIL_NOT_VERIFIED` until verified. |
| `POST /v1/auth/refresh` | `{refreshToken}` → new tokens. The old refresh token stops working. |
| `POST /v1/auth/logout` | `{refreshToken}` → 204. Ends that session. |
| `POST /v1/auth/forgot-password` | `{email}` → 202 always. Emails a reset code if the account exists. |
| `POST /v1/auth/reset-password` | `{email, code, newPassword}`. Ends every session. |
| `GET /v1/me` | Signed-in profile (Bearer token). |
| `POST /v1/admin/users` | Admin only: create an `agent` or `office` account. |
| `GET /health`, `GET /ready` | Liveness and database check. |

## Security behaviour

- **Access token**: HS256 JWT, 15 minutes. **Refresh token**: random, 30 days, stored only as a SHA-256 hash, rotated on every use. Reusing a spent token revokes the whole session (theft detection).
- **Email codes**: 6 digits, HMAC-hashed, 10 minutes, 5 wrong tries, one resend per minute. A verification code cannot be used to reset a password.
- **Rate limits** (stored in Postgres, so they survive restarts): 5 wrong passwords per email per 15 minutes (429 with `Retry-After`; a correct sign-in clears the counter), 30 failures per IP, 5 registrations per IP per hour, 3 reset requests per email per hour and 10 per IP. Change them with the variables in `.env.example`.
- Forgot-password, resend-code and verify answer the same way whether or not an account exists.
- Behind the gateway, the client IP comes from `X-Forwarded-For` (`TRUST_PROXY`, default on). If you expose port 8081 directly to the internet, set `TRUST_PROXY=false`.

## Layout

```
src/server.js        start-up (migrate, bootstrap admin, listen)
src/app.js           builds the Fastify app and wires the services
src/config.js        limits and lifetimes (env overridable)
src/db.js            pool, migration, first-admin bootstrap
src/routes/          auth.js · account.js · admin.js · health.js
src/lib/             security · sessions · codes · throttle · mailer · users · errors
migrations/          001_auth.sql
```

## Configuration

`JWT_SECRET` (32+ characters, the same value as the gateway), `PG*` or `DATABASE_URL`, `GMAIL_USER` and `GMAIL_APP_PASSWORD` (a Google app password), optional `MAIL_FROM`, and `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` to create the first admin. Without Gmail settings, development prints codes in the log and production refuses to send.

The `users` and `audit_events` tables are shared with the gateway. `POST /v1/admin/users` for office accounts needs the gateway's `offices` table, so start the gateway once first.

## Run and test

```
npm install                                   # at the project root
npm start --workspace @papertrail/auth-service
npm test --workspace @papertrail/auth-service
```
