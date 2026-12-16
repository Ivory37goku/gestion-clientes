CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY NOT NULL,
  owner_subject TEXT NOT NULL UNIQUE,
  settings TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(settings) AND json_type(settings) = 'object'),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)
);

CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('technician', 'billing')),
  team_id TEXT NOT NULL,
  PRIMARY KEY (workspace_id, subject)
);

CREATE INDEX IF NOT EXISTS workspace_members_subject ON workspace_members(subject);

CREATE TABLE IF NOT EXISTS workspace_records (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  collection TEXT NOT NULL CHECK (collection IN (
    'leads', 'clients', 'works', 'tasks', 'quotes', 'invoices', 'payments',
    'expenses', 'events', 'documents', 'team', 'inbox', 'purchases', 'stock', 'warranties'
  )),
  id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (
    json_valid(payload) AND json_type(payload) = 'object'
    AND json_type(payload, '$.id') = 'text' AND json_extract(payload, '$.id') = id
  ),
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  PRIMARY KEY (workspace_id, collection, id)
);

CREATE INDEX IF NOT EXISTS workspace_records_changes
  ON workspace_records (workspace_id, updated_at, collection, id);

CREATE TABLE IF NOT EXISTS quote_shares (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  quote_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  public_snapshot TEXT NOT NULL CHECK (json_valid(public_snapshot) AND json_type(public_snapshot) = 'object'),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL CHECK (expires_at > created_at),
  revoked_at TEXT,
  customer_decision TEXT CHECK (customer_decision IN ('accepted', 'changes')),
  customer_comment TEXT CHECK (length(customer_comment) <= 1000),
  responded_at TEXT,
  CHECK ((customer_decision IS NULL) = (responded_at IS NULL)),
  CHECK (customer_decision IS NOT 'changes' OR coalesce(length(trim(customer_comment)), 0) > 0)
);

CREATE INDEX IF NOT EXISTS quote_shares_workspace_quote ON quote_shares(workspace_id, quote_id, created_at);

CREATE TABLE IF NOT EXISTS private_attachments (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, id)
);
