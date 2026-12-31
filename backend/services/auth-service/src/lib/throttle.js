import { httpError } from "./errors.js";

/**
 * Fixed-window rate limiter stored in Postgres, so limits survive restarts and are shared by every
 * instance of the service.
 */
export function createThrottle(pool) {
  async function read(key, windowSeconds) {
    const row = (await pool.query("SELECT count, window_start FROM auth_throttle WHERE key = $1", [key])).rows[0];
    if (!row) return { count: 0, retryAfter: 0 };
    const elapsed = (Date.now() - new Date(row.window_start).getTime()) / 1000;
    if (elapsed >= windowSeconds) return { count: 0, retryAfter: 0 };
    return { count: row.count, retryAfter: Math.max(1, Math.ceil(windowSeconds - elapsed)) };
  }

  return {
    /** Throws 429 when `limit` hits were already recorded for `key` inside the window. */
    async assertAllowed(key, { limit, windowSeconds }, message) {
      const { count, retryAfter } = await read(key, windowSeconds);
      if (count >= limit) {
        const minutes = Math.ceil(retryAfter / 60);
        throw httpError(429, "TOO_MANY_REQUESTS", `${message} Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, { retryAfter });
      }
    },
    /** Records one hit, starting a fresh window if the old one has ended. */
    async hit(key, { windowSeconds }) {
      const { count } = await read(key, windowSeconds);
      if (count === 0) {
        await pool.query(
          `INSERT INTO auth_throttle (key, count, window_start) VALUES ($1, 1, $2)
           ON CONFLICT (key) DO UPDATE SET count = 1, window_start = EXCLUDED.window_start`,
          [key, new Date()]
        );
      } else {
        await pool.query("UPDATE auth_throttle SET count = count + 1 WHERE key = $1", [key]);
      }
    },
    async clear(key) {
      await pool.query("DELETE FROM auth_throttle WHERE key = $1", [key]);
    }
  };
}
