-- The auth service owns accounts, sessions and the security tables below.
-- `users` and `audit_events` are shared with the api-gateway, so they are created only if missing.
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('citizen', 'agent', 'office', 'admin')),
  office_code TEXT,
  full_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  place_of_birth TEXT NOT NULL,
  gender TEXT NOT NULL,
  phone TEXT NOT NULL,
  region TEXT NOT NULL,
  nationality TEXT NOT NULL DEFAULT 'Cameroonian',
  mother_name TEXT,
  father_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((role = 'office' AND office_code IS NOT NULL) OR role != 'office')
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS nationality TEXT NOT NULL DEFAULT 'Cameroonian';
ALTER TABLE users ADD COLUMN IF NOT EXISTS mother_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS father_name TEXT;
-- Accounts that existed before email verification count as verified; new rows default to unverified.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ALTER COLUMN email_verified SET DEFAULT false;

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY,
  actor_id UUID REFERENCES users(id),
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id UUID,
  outcome TEXT NOT NULL,
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One-time 6-digit codes sent by email. purpose is 'verify_email' or 'reset_password'.
CREATE TABLE IF NOT EXISTS email_codes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, purpose)
);

-- Refresh tokens are stored only as a SHA-256 hash. A family is every token descended from one sign-in.
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id UUID NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS refresh_tokens_family_idx ON refresh_tokens (family_id);

-- Counters for rate limiting (login attempts, registrations, password-reset requests).
CREATE TABLE IF NOT EXISTS auth_throttle (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now()
);
