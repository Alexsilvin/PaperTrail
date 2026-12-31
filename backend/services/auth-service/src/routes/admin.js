import { randomUUID } from "node:crypto";
import { EMAIL_PATTERN, httpError, requireValue } from "../lib/errors.js";
import { hashPassword, validatePassword } from "../lib/security.js";
import { publicUser, USER_COLUMNS } from "../lib/users.js";

export default async function adminRoutes(app, { pool, authenticate, audit }) {
  // Creates agent and office accounts. Admins only; these accounts need no email verification.
  app.post("/v1/admin/users", async (request, reply) => {
    const admin = await authenticate(request, ["admin"]);
    const body = request.body || {};
    if (!["agent", "office"].includes(body.role)) throw httpError(400, "INVALID_ROLE", "Only agent or office accounts can be provisioned here.");
    const email = requireValue(body.email, "Email", 254).toLowerCase();
    if (!EMAIL_PATTERN.test(email)) throw httpError(400, "INVALID_EMAIL", "Enter a valid email address.");
    if (!validatePassword(body.password)) throw httpError(400, "WEAK_PASSWORD", "Use at least 12 characters with uppercase, lowercase, and a number.");
    const officeCode = body.role === "office" ? requireValue(body.officeCode, "Office code", 80) : null;
    if (officeCode) {
      let office;
      try {
        office = await pool.query("SELECT code FROM offices WHERE code = $1 AND active = true", [officeCode]);
      } catch (error) {
        // The offices table is created by the api-gateway; it does not exist until the gateway has started once.
        if (error.code === "42P01") throw httpError(503, "OFFICES_UNAVAILABLE", "The office directory is not available yet. Start the api-gateway first.");
        throw error;
      }
      if (!office.rows[0]) throw httpError(400, "INVALID_OFFICE", "Choose an active office before creating its account.");
    }
    try {
      const result = await pool.query(
        `INSERT INTO users (id, email, password_hash, role, office_code, full_name, date_of_birth, place_of_birth, gender, phone, region, email_verified)
         VALUES ($1, $2, $3, $4, $5, $6, '1970-01-01', 'Not applicable', 'Not specified', 'Not specified', 'Not specified', true)
         RETURNING ${USER_COLUMNS}`,
        [randomUUID(), email, await hashPassword(body.password), body.role, officeCode, requireValue(body.fullName, "Full name", 160)]
      );
      await audit(request, "staff.provision", "user", result.rows[0].id, "success", admin.id);
      reply.code(201).send({ user: publicUser(result.rows[0]) });
    } catch (error) {
      if (error.code === "23505") throw httpError(409, "EMAIL_IN_USE", "An account already uses this email address.");
      throw error;
    }
  });
}
