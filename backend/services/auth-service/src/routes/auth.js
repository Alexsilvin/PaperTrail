import { randomUUID } from "node:crypto";
import { EMAIL_PATTERN, httpError, requireValue, validDate } from "../lib/errors.js";
import { hashPassword, validatePassword, verifyPassword } from "../lib/security.js";
import { publicUser, USER_COLUMNS } from "../lib/users.js";

const WEAK = "Use at least 12 characters with uppercase, lowercase, and a number.";

export default async function authRoutes(app, { pool, config, throttle, codes, sessions, loadUser, audit }) {
  const loginWindow = { windowSeconds: config.loginWindowMinutes * 60 };
  const hourWindow = { windowSeconds: 3600 };

  const findByEmail = async (email) => (await pool.query("SELECT * FROM users WHERE email = $1", [email])).rows[0];
  const signedIn = async (user) => ({ ...(await sessions.start(user)), user: publicUser(user) });

  // --- Registration and email verification -------------------------------------------------------------

  app.post("/v1/auth/register", async (request, reply) => {
    const ipKey = `register:${request.ip}`;
    await throttle.assertAllowed(ipKey, { limit: config.registerMaxPerHour, ...hourWindow }, "Too many accounts were created from this connection.");
    await throttle.hit(ipKey, hourWindow);

    const body = request.body || {};
    const email = requireValue(body.email, "Email", 254).toLowerCase();
    const dateOfBirth = body.dateOfBirth;
    if (!EMAIL_PATTERN.test(email)) throw httpError(400, "INVALID_EMAIL", "Enter a valid email address.");
    if (!validDate(dateOfBirth) || dateOfBirth >= new Date().toISOString().slice(0, 10)) throw httpError(400, "INVALID_DATE", "Enter a valid date of birth in the past.");
    if (!validatePassword(body.password)) throw httpError(400, "WEAK_PASSWORD", WEAK);
    if (body.passwordAcknowledged !== true) throw httpError(400, "PASSWORD_REMINDER_REQUIRED", "Confirm that you will keep your password safe and remember it.");

    const id = randomUUID();
    try {
      const result = await pool.query(
        `INSERT INTO users (id, email, password_hash, role, full_name, date_of_birth, place_of_birth, gender, phone, region, nationality, mother_name, father_name, email_verified)
         VALUES ($1, $2, $3, 'citizen', $4, $5, $6, $7, $8, $9, $10, $11, $12, false)
         RETURNING ${USER_COLUMNS}`,
        [
          id, email, await hashPassword(body.password),
          requireValue(body.fullName, "Full name", 160), dateOfBirth,
          requireValue(body.placeOfBirth, "Place of birth", 120), requireValue(body.gender, "Gender", 40),
          requireValue(body.phone, "Phone number", 40), requireValue(body.region, "Region", 80),
          requireValue(body.nationality || "Cameroonian", "Nationality", 80),
          typeof body.motherName === "string" ? body.motherName.trim().slice(0, 160) : "",
          typeof body.fatherName === "string" ? body.fatherName.trim().slice(0, 160) : ""
        ]
      );
      await audit(request, "account.register", "user", id, "success", id);
      await codes.issue(result.rows[0], "verify_email", { force: true });
      reply.code(201).send({ verificationRequired: true, email, expiresInMinutes: config.codeMinutes });
    } catch (error) {
      if (error.code === "23505") throw httpError(409, "EMAIL_IN_USE", "An account already uses this email address. Sign in to continue.");
      throw error;
    }
  });

  app.post("/v1/auth/verify-email", async (request, reply) => {
    const email = requireValue(request.body?.email, "Email", 254).toLowerCase();
    const user = await findByEmail(email);
    if (!user || user.role !== "citizen") throw httpError(400, "INVALID_CODE", "That code is not correct or has expired. Request a new one.");
    if (user.email_verified) throw httpError(409, "ALREADY_VERIFIED", "This email is already verified. Sign in.");
    try {
      await codes.consume(user, "verify_email", request.body?.code);
    } catch (error) {
      await audit(request, "account.verify_email", "user", user.id, "denied", user.id);
      throw error;
    }
    await pool.query("UPDATE users SET email_verified = true WHERE id = $1", [user.id]);
    await audit(request, "account.verify_email", "user", user.id, "success", user.id);
    reply.send(await signedIn(user));
  });

  app.post("/v1/auth/resend-code", async (request, reply) => {
    const email = requireValue(request.body?.email, "Email", 254).toLowerCase();
    const user = await findByEmail(email);
    // Same answer whether or not the account exists, so this cannot be used to probe for emails.
    if (user && user.role === "citizen" && !user.email_verified) await codes.issue(user, "verify_email");
    reply.code(202).send({ sent: true, expiresInMinutes: config.codeMinutes, resendAfterSeconds: config.resendSeconds });
  });

  // --- Sign in, refresh, sign out ----------------------------------------------------------------------

  app.post("/v1/auth/login", async (request, reply) => {
    const email = requireValue(request.body?.email, "Email", 254).toLowerCase();
    const password = request.body?.password;
    const emailKey = `login:${email}`;
    const ipKey = `login-ip:${request.ip}`;
    const message = "Too many sign-in attempts.";
    await throttle.assertAllowed(emailKey, { limit: config.loginMaxAttempts, ...loginWindow }, message);
    await throttle.assertAllowed(ipKey, { limit: config.loginIpMaxAttempts, ...loginWindow }, message);

    const user = await findByEmail(email);
    if (!user || typeof password !== "string" || !(await verifyPassword(password, user.password_hash))) {
      await throttle.hit(emailKey, loginWindow);
      await throttle.hit(ipKey, loginWindow);
      await audit(request, "account.login", "user", null, "denied", user?.id || null);
      throw httpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    }
    if (user.role === "citizen" && !user.email_verified) {
      await audit(request, "account.login", "user", user.id, "unverified", user.id);
      await codes.issue(user, "verify_email");
      throw httpError(403, "EMAIL_NOT_VERIFIED", "Verify your email first. We sent you a new code.");
    }
    await throttle.clear(emailKey);
    await audit(request, "account.login", "user", user.id, "success", user.id);
    reply.send(await signedIn(user));
  });

  app.post("/v1/auth/refresh", async (request, reply) => {
    const { user, tokens } = await sessions.rotate(request.body?.refreshToken, loadUser);
    reply.send({ ...tokens, user: publicUser(user) });
  });

  app.post("/v1/auth/logout", async (request, reply) => {
    await sessions.revoke(request.body?.refreshToken);
    reply.code(204).send();
  });

  // --- Forgotten password ------------------------------------------------------------------------------

  app.post("/v1/auth/forgot-password", async (request, reply) => {
    const email = requireValue(request.body?.email, "Email", 254).toLowerCase();
    const emailKey = `forgot:${email}`;
    const ipKey = `forgot-ip:${request.ip}`;
    const message = "Too many password reset requests.";
    await throttle.assertAllowed(emailKey, { limit: config.forgotMaxPerHour, ...hourWindow }, message);
    await throttle.assertAllowed(ipKey, { limit: config.forgotIpMaxPerHour, ...hourWindow }, message);
    await throttle.hit(emailKey, hourWindow);
    await throttle.hit(ipKey, hourWindow);

    const user = await findByEmail(email);
    // Always the same answer, so the endpoint cannot be used to discover which emails have accounts.
    if (user && (user.role !== "citizen" || user.email_verified)) {
      await codes.issue(user, "reset_password");
      await audit(request, "account.forgot_password", "user", user.id, "success", user.id);
    }
    reply.code(202).send({ sent: true, expiresInMinutes: config.codeMinutes });
  });

  app.post("/v1/auth/reset-password", async (request, reply) => {
    const email = requireValue(request.body?.email, "Email", 254).toLowerCase();
    if (!validatePassword(request.body?.newPassword)) throw httpError(400, "WEAK_PASSWORD", WEAK);
    const user = await findByEmail(email);
    if (!user) throw httpError(400, "INVALID_CODE", "That code is not correct or has expired. Request a new one.");
    try {
      await codes.consume(user, "reset_password", request.body?.code);
    } catch (error) {
      await audit(request, "account.reset_password", "user", user.id, "denied", user.id);
      throw error;
    }
    await pool.query("UPDATE users SET password_hash = $2 WHERE id = $1", [user.id, await hashPassword(request.body.newPassword)]);
    // A reset ends every existing session and clears any sign-in lockout.
    await sessions.revokeAll(user.id);
    await throttle.clear(`login:${email}`);
    await audit(request, "account.reset_password", "user", user.id, "success", user.id);
    reply.send({ reset: true });
  });
}
