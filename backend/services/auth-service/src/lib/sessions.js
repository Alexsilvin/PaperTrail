import { randomUUID } from "node:crypto";
import { httpError } from "./errors.js";
import { createAccessToken, randomToken, sha256 } from "./security.js";

/**
 * Access token (short-lived JWT) plus a rotating refresh token.
 * Each refresh token works once. Presenting a used token again means it was probably stolen, so the
 * whole family of tokens from that sign-in is revoked.
 */
export function createSessionService({ pool, secret, config }) {
  const invalid = () => httpError(401, "INVALID_REFRESH_TOKEN", "Your session has ended. Please sign in again.");

  async function issueRefresh(user, familyId = randomUUID()) {
    const token = randomToken(48);
    await pool.query(
      `INSERT INTO refresh_tokens (id, user_id, family_id, token_hash, expires_at) VALUES ($1, $2, $3, $4, $5)`,
      [randomUUID(), user.id, familyId, sha256(token), new Date(Date.now() + config.refreshTokenDays * 86400000)]
    );
    return token;
  }

  async function start(user, familyId) {
    return {
      token: createAccessToken(user, secret, { minutes: config.accessTokenMinutes }),
      refreshToken: await issueRefresh(user, familyId),
      expiresIn: config.accessTokenMinutes * 60
    };
  }

  return {
    start: (user) => start(user),

    async rotate(refreshToken, loadUser) {
      if (typeof refreshToken !== "string" || refreshToken.length < 20 || refreshToken.length > 200) throw invalid();
      const row = (await pool.query("SELECT * FROM refresh_tokens WHERE token_hash = $1", [sha256(refreshToken)])).rows[0];
      if (!row) throw invalid();
      // Atomically spend the token; if somebody already did, this is a replay.
      const spent = await pool.query(
        "UPDATE refresh_tokens SET revoked_at = $2 WHERE id = $1 AND revoked_at IS NULL RETURNING id",
        [row.id, new Date()]
      );
      if (!spent.rows[0]) {
        await pool.query("UPDATE refresh_tokens SET revoked_at = $2 WHERE family_id = $1 AND revoked_at IS NULL", [row.family_id, new Date()]);
        throw invalid();
      }
      if (new Date(row.expires_at).getTime() < Date.now()) throw invalid();
      const user = await loadUser(row.user_id);
      if (!user || (user.role === "citizen" && !user.email_verified)) throw invalid();
      return { user, tokens: await start(user, row.family_id) };
    },

    async revoke(refreshToken) {
      if (typeof refreshToken !== "string" || !refreshToken) return;
      const row = (await pool.query("SELECT family_id FROM refresh_tokens WHERE token_hash = $1", [sha256(refreshToken)])).rows[0];
      if (row) await pool.query("UPDATE refresh_tokens SET revoked_at = $2 WHERE family_id = $1 AND revoked_at IS NULL", [row.family_id, new Date()]);
    },

    async revokeAll(userId) {
      await pool.query("UPDATE refresh_tokens SET revoked_at = $2 WHERE user_id = $1 AND revoked_at IS NULL", [userId, new Date()]);
    }
  };
}
