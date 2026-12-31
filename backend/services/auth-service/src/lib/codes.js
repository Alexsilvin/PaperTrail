import { randomInt } from "node:crypto";
import { httpError } from "./errors.js";
import { hmac, safeEqualHex } from "./security.js";

/** One-time email codes for verifying an address and for resetting a password. */
export function createCodeService({ pool, secret, mailer, config, log }) {
  const hash = (userId, purpose, code) => hmac(secret, `${purpose}:${userId}:${code}`);

  return {
    /** Emails a fresh code. Returns false (and sends nothing) while the resend cooldown is running. */
    async issue(user, purpose, { force = false } = {}) {
      if (!force) {
        const recent = (await pool.query("SELECT last_sent_at FROM email_codes WHERE user_id = $1 AND purpose = $2", [user.id, purpose])).rows[0];
        if (recent && Date.now() - new Date(recent.last_sent_at).getTime() < config.resendSeconds * 1000) return false;
      }
      const code = String(randomInt(0, 1000000)).padStart(6, "0");
      await pool.query(
        `INSERT INTO email_codes (user_id, purpose, code_hash, expires_at, attempts, last_sent_at)
         VALUES ($1, $2, $3, $4, 0, $5)
         ON CONFLICT (user_id, purpose) DO UPDATE
           SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, last_sent_at = EXCLUDED.last_sent_at`,
        [user.id, purpose, hash(user.id, purpose, code), new Date(Date.now() + config.codeMinutes * 60000), new Date()]
      );
      try {
        await mailer.sendCode({ to: user.email, name: user.full_name, code, minutes: config.codeMinutes, purpose });
      } catch (error) {
        log.error({ err: error }, "Sending the email failed");
        throw httpError(502, "EMAIL_SEND_FAILED", "We could not send the email. Please try again in a moment.");
      }
      return true;
    },

    /** Checks a submitted code. Wrong guesses are counted; the code is consumed on success. */
    async consume(user, purpose, submitted) {
      const code = String(submitted ?? "").trim();
      const wrong = () => httpError(400, "INVALID_CODE", "That code is not correct or has expired. Request a new one.");
      if (!/^\d{6}$/.test(code)) throw wrong();
      const stored = (await pool.query("SELECT * FROM email_codes WHERE user_id = $1 AND purpose = $2", [user.id, purpose])).rows[0];
      if (!stored || new Date(stored.expires_at).getTime() < Date.now() || stored.attempts >= config.maxCodeAttempts) {
        throw httpError(400, "CODE_EXPIRED", "That code has expired or was tried too many times. Request a new one.");
      }
      if (!safeEqualHex(stored.code_hash, hash(user.id, purpose, code))) {
        await pool.query("UPDATE email_codes SET attempts = attempts + 1 WHERE user_id = $1 AND purpose = $2", [user.id, purpose]);
        throw wrong();
      }
      await pool.query("DELETE FROM email_codes WHERE user_id = $1 AND purpose = $2", [user.id, purpose]);
    }
  };
}
