CREATE TABLE sync_accounts (
  subject TEXT PRIMARY KEY NOT NULL
);

CREATE TABLE sync_devices (
  token_hash TEXT PRIMARY KEY NOT NULL CHECK (length(token_hash) = 64),
  subject TEXT NOT NULL REFERENCES sync_accounts(subject) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE sync_heads (
  app TEXT NOT NULL CHECK (app IN ('clientes', 'laboral')),
  subject TEXT NOT NULL REFERENCES sync_accounts(subject) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  write_id TEXT NOT NULL,
  PRIMARY KEY (app, subject)
);

CREATE TABLE sync_parts (
  app TEXT NOT NULL,
  subject TEXT NOT NULL,
  section TEXT NOT NULL,
  position INTEGER NOT NULL,
  value TEXT NOT NULL CHECK (json_valid(value) AND length(CAST(value AS BLOB)) <= 1000000),
  PRIMARY KEY (app, subject, section, position),
  FOREIGN KEY (app, subject) REFERENCES sync_heads(app, subject) ON DELETE CASCADE
);

CREATE TABLE sync_files (
  subject TEXT NOT NULL REFERENCES sync_accounts(subject) ON DELETE CASCADE,
  id TEXT NOT NULL,
  position INTEGER NOT NULL,
  content_type TEXT NOT NULL,
  bytes BLOB NOT NULL CHECK (length(bytes) <= 524288),
  PRIMARY KEY (subject, id, position)
);
