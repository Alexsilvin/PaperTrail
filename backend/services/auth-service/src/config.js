const int = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

/** Every limit can be changed with an environment variable; defaults suit a public deployment. */
export function loadConfig(overrides = {}) {
  return {
    accessTokenMinutes: int("ACCESS_TOKEN_MINUTES", 15),
    refreshTokenDays: int("REFRESH_TOKEN_DAYS", 30),
    codeMinutes: int("CODE_MINUTES", 10),
    maxCodeAttempts: int("MAX_CODE_ATTEMPTS", 5),
    resendSeconds: int("RESEND_SECONDS", 60),
    loginMaxAttempts: int("LOGIN_MAX_ATTEMPTS", 5),
    loginIpMaxAttempts: int("LOGIN_IP_MAX_ATTEMPTS", 30),
    loginWindowMinutes: int("LOGIN_WINDOW_MINUTES", 15),
    registerMaxPerHour: int("REGISTER_MAX_PER_HOUR", 5),
    forgotMaxPerHour: int("FORGOT_MAX_PER_HOUR", 3),
    forgotIpMaxPerHour: int("FORGOT_IP_MAX_PER_HOUR", 10),
    ...overrides
  };
}
