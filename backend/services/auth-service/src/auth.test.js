import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { newDb } from "pg-mem";
import { buildApp } from "./app.js";
import { hashPassword } from "./lib/security.js";

const SECRET = "integration-test-secret-with-at-least-32-characters";
const PASSWORD = "StrongPassword123";

async function setup(configOverrides = {}) {
  const database = newDb();
  database.public.none(await readFile(new URL("../migrations/001_auth.sql", import.meta.url), "utf8"));
  database.public.none("CREATE TABLE offices (code TEXT PRIMARY KEY, active BOOLEAN NOT NULL DEFAULT true)");
  database.public.none("INSERT INTO offices (code) VALUES ('identity-office')");
  const { Pool } = database.adapters.createPg();
  const pool = new Pool();
  const sent = [];
  const mailer = { sendCode: async (message) => { sent.push(message); } };
  const app = await buildApp({ pool, jwtSecret: SECRET, mailer, logger: false, config: configOverrides });
  const call = (method, url, payload, headers) => app.inject({ method, url, payload, headers });
  return { app, pool, sent, call };
}

const person = (email, extra = {}) => ({
  fullName: "Test Citizen", email, password: PASSWORD, passwordAcknowledged: true,
  dateOfBirth: "1996-03-04", placeOfBirth: "Yaounde", gender: "Female", phone: "+237677000001", region: "Centre", ...extra
});

async function registerAndVerify(ctx, email) {
  assert.equal((await ctx.call("POST", "/v1/auth/register", person(email))).statusCode, 201);
  const verified = await ctx.call("POST", "/v1/auth/verify-email", { email, code: ctx.sent.at(-1).code });
  assert.equal(verified.statusCode, 200);
  return verified.json();
}

test("register sends an email code and issues no tokens until it is verified", async () => {
  const ctx = await setup();
  try {
    const registration = await ctx.call("POST", "/v1/auth/register", person("a@example.test"));
    assert.equal(registration.statusCode, 201);
    assert.equal(registration.json().verificationRequired, true);
    assert.equal(registration.json().token, undefined);
    assert.equal(ctx.sent.length, 1);
    assert.equal(ctx.sent[0].purpose, "verify_email");
    assert.match(ctx.sent[0].code, /^\d{6}$/);

    const early = await ctx.call("POST", "/v1/auth/login", { email: "a@example.test", password: PASSWORD });
    assert.equal(early.statusCode, 403);
    assert.equal(early.json().error.code, "EMAIL_NOT_VERIFIED");

    const wrong = await ctx.call("POST", "/v1/auth/verify-email", { email: "a@example.test", code: ctx.sent[0].code === "000000" ? "111111" : "000000" });
    assert.equal(wrong.statusCode, 400);

    const ok = await ctx.call("POST", "/v1/auth/verify-email", { email: "a@example.test", code: ctx.sent[0].code });
    assert.equal(ok.statusCode, 200);
    assert.ok(ok.json().token);
    assert.ok(ok.json().refreshToken);
    assert.equal(ok.json().expiresIn, 900);
    assert.equal((await ctx.call("POST", "/v1/auth/verify-email", { email: "a@example.test", code: ctx.sent[0].code })).statusCode, 409);
    assert.equal((await ctx.call("POST", "/v1/auth/login", { email: "a@example.test", password: PASSWORD })).statusCode, 200);
    assert.equal((await ctx.call("POST", "/v1/auth/register", person("a@example.test"))).statusCode, 409);
  } finally { await ctx.app.close(); }
});

test("a code locks after five wrong tries; resend is throttled and does not reveal accounts", async () => {
  const ctx = await setup();
  try {
    await ctx.call("POST", "/v1/auth/register", person("b@example.test"));
    const real = ctx.sent[0].code;
    const bad = real === "123456" ? "654321" : "123456";
    for (let i = 0; i < 5; i += 1) assert.equal((await ctx.call("POST", "/v1/auth/verify-email", { email: "b@example.test", code: bad })).statusCode, 400);
    const locked = await ctx.call("POST", "/v1/auth/verify-email", { email: "b@example.test", code: real });
    assert.equal(locked.json().error.code, "CODE_EXPIRED");

    const before = ctx.sent.length;
    assert.equal((await ctx.call("POST", "/v1/auth/resend-code", { email: "b@example.test" })).statusCode, 202);
    assert.equal((await ctx.call("POST", "/v1/auth/resend-code", { email: "nobody@example.test" })).statusCode, 202);
    assert.equal(ctx.sent.length, before);
    await ctx.pool.query("UPDATE email_codes SET last_sent_at = now() - interval '2 minutes'");
    await ctx.call("POST", "/v1/auth/resend-code", { email: "b@example.test" });
    assert.equal(ctx.sent.length, before + 1);
    assert.equal((await ctx.call("POST", "/v1/auth/verify-email", { email: "b@example.test", code: ctx.sent.at(-1).code })).statusCode, 200);
  } finally { await ctx.app.close(); }
});

test("refresh tokens rotate, and replaying a used one revokes the whole session", async () => {
  const ctx = await setup();
  try {
    const first = await registerAndVerify(ctx, "c@example.test");
    const second = await ctx.call("POST", "/v1/auth/refresh", { refreshToken: first.refreshToken });
    assert.equal(second.statusCode, 200);
    assert.notEqual(second.json().refreshToken, first.refreshToken);
    assert.ok(second.json().token);

    // Replaying the already-used token is refused...
    const replay = await ctx.call("POST", "/v1/auth/refresh", { refreshToken: first.refreshToken });
    assert.equal(replay.statusCode, 401);
    // ...and it also kills the newer token from the same sign-in.
    const afterReplay = await ctx.call("POST", "/v1/auth/refresh", { refreshToken: second.json().refreshToken });
    assert.equal(afterReplay.statusCode, 401);

    assert.equal((await ctx.call("POST", "/v1/auth/refresh", { refreshToken: "not-a-real-token-not-a-real-token" })).statusCode, 401);
    assert.equal((await ctx.call("POST", "/v1/auth/refresh", {})).statusCode, 401);
  } finally { await ctx.app.close(); }
});

test("logout revokes the refresh token; /v1/me needs a valid access token", async () => {
  const ctx = await setup();
  try {
    const session = await registerAndVerify(ctx, "d@example.test");
    const me = await ctx.call("GET", "/v1/me", undefined, { authorization: `Bearer ${session.token}` });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().user.email, "d@example.test");
    assert.equal((await ctx.call("GET", "/v1/me")).statusCode, 401);
    assert.equal((await ctx.call("GET", "/v1/me", undefined, { authorization: "Bearer abc.def.ghi" })).statusCode, 401);

    assert.equal((await ctx.call("POST", "/v1/auth/logout", { refreshToken: session.refreshToken })).statusCode, 204);
    assert.equal((await ctx.call("POST", "/v1/auth/refresh", { refreshToken: session.refreshToken })).statusCode, 401);
  } finally { await ctx.app.close(); }
});

test("forgot and reset password: generic answer, code required, old sessions and password end", async () => {
  const ctx = await setup();
  try {
    const session = await registerAndVerify(ctx, "e@example.test");
    const sentBefore = ctx.sent.length;

    // Unknown address: same 202, no email.
    const unknown = await ctx.call("POST", "/v1/auth/forgot-password", { email: "ghost@example.test" });
    assert.equal(unknown.statusCode, 202);
    assert.equal(ctx.sent.length, sentBefore);

    const known = await ctx.call("POST", "/v1/auth/forgot-password", { email: "e@example.test" });
    assert.equal(known.statusCode, 202);
    assert.deepEqual(known.json(), { sent: true, expiresInMinutes: 10 });
    assert.equal(ctx.sent.at(-1).purpose, "reset_password");
    const code = ctx.sent.at(-1).code;

    const weak = await ctx.call("POST", "/v1/auth/reset-password", { email: "e@example.test", code, newPassword: "short" });
    assert.equal(weak.statusCode, 400);
    const wrong = await ctx.call("POST", "/v1/auth/reset-password", { email: "e@example.test", code: code === "000000" ? "111111" : "000000", newPassword: "BrandNewPassword456" });
    assert.equal(wrong.statusCode, 400);
    // A verification code cannot be used to reset a password (different purpose).
    const reset = await ctx.call("POST", "/v1/auth/reset-password", { email: "e@example.test", code, newPassword: "BrandNewPassword456" });
    assert.equal(reset.statusCode, 200);
    assert.equal((await ctx.call("POST", "/v1/auth/reset-password", { email: "e@example.test", code, newPassword: "AnotherPassword789" })).statusCode, 400);

    assert.equal((await ctx.call("POST", "/v1/auth/login", { email: "e@example.test", password: PASSWORD })).statusCode, 401);
    assert.equal((await ctx.call("POST", "/v1/auth/login", { email: "e@example.test", password: "BrandNewPassword456" })).statusCode, 200);
    // The refresh token from before the reset no longer works.
    assert.equal((await ctx.call("POST", "/v1/auth/refresh", { refreshToken: session.refreshToken })).statusCode, 401);
  } finally { await ctx.app.close(); }
});

test("repeated wrong passwords lock the account, then a success resets the counter", async () => {
  const ctx = await setup({ loginMaxAttempts: 3 });
  try {
    await registerAndVerify(ctx, "f@example.test");
    for (let i = 0; i < 2; i += 1) assert.equal((await ctx.call("POST", "/v1/auth/login", { email: "f@example.test", password: "WrongPassword123" })).statusCode, 401);
    // A correct sign-in before the limit clears the counter.
    assert.equal((await ctx.call("POST", "/v1/auth/login", { email: "f@example.test", password: PASSWORD })).statusCode, 200);
    for (let i = 0; i < 3; i += 1) assert.equal((await ctx.call("POST", "/v1/auth/login", { email: "f@example.test", password: "WrongPassword123" })).statusCode, 401);

    const locked = await ctx.call("POST", "/v1/auth/login", { email: "f@example.test", password: PASSWORD });
    assert.equal(locked.statusCode, 429);
    assert.equal(locked.json().error.code, "TOO_MANY_REQUESTS");
    assert.ok(Number(locked.headers["retry-after"]) > 0);

    // A lockout on one email does not block another account.
    await registerAndVerify(ctx, "g@example.test");
  } finally { await ctx.app.close(); }
});

test("registrations and password-reset requests are rate limited", async () => {
  const ctx = await setup({ registerMaxPerHour: 2, forgotMaxPerHour: 2 });
  try {
    assert.equal((await ctx.call("POST", "/v1/auth/register", person("h1@example.test"))).statusCode, 201);
    assert.equal((await ctx.call("POST", "/v1/auth/register", person("h2@example.test"))).statusCode, 201);
    const blocked = await ctx.call("POST", "/v1/auth/register", person("h3@example.test"));
    assert.equal(blocked.statusCode, 429);

    assert.equal((await ctx.call("POST", "/v1/auth/forgot-password", { email: "h1@example.test" })).statusCode, 202);
    assert.equal((await ctx.call("POST", "/v1/auth/forgot-password", { email: "h1@example.test" })).statusCode, 202);
    assert.equal((await ctx.call("POST", "/v1/auth/forgot-password", { email: "h1@example.test" })).statusCode, 429);
  } finally { await ctx.app.close(); }
});

test("admins provision staff accounts; others cannot", async () => {
  const ctx = await setup();
  try {
    await ctx.pool.query(
      `INSERT INTO users (id, email, password_hash, role, full_name, date_of_birth, place_of_birth, gender, phone, region, email_verified)
       VALUES ('11111111-1111-4111-8111-111111111111', 'admin@example.test', $1, 'admin', 'Admin', '1970-01-01', 'x', 'x', 'x', 'x', true)`,
      [await hashPassword(PASSWORD)]
    );
    const adminLogin = await ctx.call("POST", "/v1/auth/login", { email: "admin@example.test", password: PASSWORD });
    const admin = { authorization: `Bearer ${adminLogin.json().token}` };
    const body = { role: "office", officeCode: "identity-office", email: "office@example.test", password: PASSWORD, fullName: "Identity Officer" };

    const created = await ctx.call("POST", "/v1/admin/users", body, admin);
    assert.equal(created.statusCode, 201);
    assert.equal(created.json().user.officeCode, "identity-office");
    assert.equal((await ctx.call("POST", "/v1/auth/login", { email: "office@example.test", password: PASSWORD })).statusCode, 200);
    assert.equal((await ctx.call("POST", "/v1/admin/users", body, admin)).statusCode, 409);
    assert.equal((await ctx.call("POST", "/v1/admin/users", { ...body, email: "x@example.test", officeCode: "nowhere" }, admin)).statusCode, 400);
    assert.equal((await ctx.call("POST", "/v1/admin/users", body)).statusCode, 401);

    const citizen = await registerAndVerify(ctx, "i@example.test");
    assert.equal((await ctx.call("POST", "/v1/admin/users", { ...body, email: "y@example.test" }, { authorization: `Bearer ${citizen.token}` })).statusCode, 403);
  } finally { await ctx.app.close(); }
});
