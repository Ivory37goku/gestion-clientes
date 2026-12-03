CREATE TABLE IF NOT EXISTS sync_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_legacy_owners (
  email TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS sync_email_verifications (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  claimed_by TEXT
);

CREATE TABLE IF NOT EXISTS sync_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES sync_accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sync_sessions_user ON sync_sessions(user_id);

CREATE TABLE IF NOT EXISTS sync_auth_attempts (
  key TEXT PRIMARY KEY NOT NULL,
  period INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
