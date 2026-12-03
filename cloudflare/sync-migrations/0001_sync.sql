CREATE TABLE IF NOT EXISTS gestion_clientes (
  user_id TEXT NOT NULL PRIMARY KEY,
  payload TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS ivory37_sync (
  user_id TEXT NOT NULL PRIMARY KEY,
  payload TEXT NOT NULL DEFAULT '{"pagos":[],"viajes":[],"ajustes":[],"jornadas":[]}',
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sync_attachments (
  user_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  part INTEGER NOT NULL,
  content BLOB NOT NULL,
  PRIMARY KEY (user_id, filename, part)
);
