import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import { randomUUID } from "node:crypto";
import { loadConfig } from "./config.js";
import { httpError } from "./lib/errors.js";
import { createCodeService } from "./lib/codes.js";
import { createMailer } from "./lib/mailer.js";
import { createSessionService } from "./lib/sessions.js";
import { USER_COLUMNS } from "./lib/users.js";
import { createThrottle } from "./lib/throttle.js";
import { verifyAccessToken } from "./lib/security.js";
import healthRoutes from "./routes/health.js";
import authRoutes from "./routes/auth.js";
import accountRoutes from "./routes/account.js";
import adminRoutes from "./routes/admin.js";

export async function buildApp({ pool, jwtSecret, mailer, config: configOverrides, logger = true } = {}) {
  const secret = jwtSecret || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
  if (!pool) throw new Error("A PostgreSQL pool is required.");

  const config = loadConfig(configOverrides);
  const app = Fastify({ logger, trustProxy: process.env.TRUST_PROXY !== "false" });
  await app.register(cors, { origin: process.env.CORS_ORIGIN || "http://localhost:3000" });
  await app.register(helmet);

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error }, "Request failed");
    const statusCode = Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode < 600 ? error.statusCode : 500;
    if (error.retryAfter) reply.header("Retry-After", String(error.retryAfter));
    reply.status(statusCode).send({
      error: {
        code: error.code && /^[A-Z_]+$/.test(error.code) ? error.code : statusCode === 500 ? "INTERNAL_ERROR" : "BAD_REQUEST",
        message: statusCode === 500 ? "An unexpected error occurred." : error.message,
        requestId: request.id
      }
    });
  });

  const log = app.log;
  const services = {
    pool,
    secret,
    config,
    throttle: createThrottle(pool),
    codes: createCodeService({ pool, secret, mailer: mailer || createMailer(), config, log }),
    sessions: createSessionService({ pool, secret, config }),
    async loadUser(id) {
      return (await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id])).rows[0];
    },
    async audit(request, action, resourceType, resourceId, outcome = "success", actorId = null) {
      await pool.query(
        `INSERT INTO audit_events (id, actor_id, action, resource_type, resource_id, outcome, request_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [randomUUID(), actorId, action, resourceType, resourceId || null, outcome, request.id]
      );
    },
    /** Returns the signed-in account for a Bearer token, or throws 401. Optionally restricts roles. */
    async authenticate(request, roles) {
      const match = typeof request.headers.authorization === "string" && request.headers.authorization.match(/^Bearer (.+)$/);
      const claims = match && verifyAccessToken(match[1], secret);
      if (!claims) throw httpError(401, "UNAUTHENTICATED", "Please sign in again.");
      const user = await services.loadUser(claims.sub);
      if (!user) throw httpError(401, "UNAUTHENTICATED", "Account is unavailable.");
      if (roles && !roles.includes(user.role)) throw httpError(403, "FORBIDDEN", "You do not have permission to perform this action.");
      return user;
    }
  };

  await app.register(healthRoutes, services);
  await app.register(authRoutes, services);
  await app.register(accountRoutes, services);
  await app.register(adminRoutes, services);

  app.addHook("onClose", async () => {
    if (pool.end) await pool.end();
  });
  return app;
}
