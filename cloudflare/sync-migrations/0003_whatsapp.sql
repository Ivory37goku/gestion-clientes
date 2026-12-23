-- Mensajes del número oficial de WhatsApp. `id` es el de Meta en los recibidos
-- y el que genera la app en los enviados; así un reintento no envía dos veces.
CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id TEXT PRIMARY KEY NOT NULL,
  wamid TEXT UNIQUE,
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  phone TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('received', 'sending', 'unknown', 'sent', 'delivered', 'read', 'failed')),
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  revision INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS whatsapp_messages_revision ON whatsapp_messages(revision);
CREATE INDEX IF NOT EXISTS whatsapp_messages_phone ON whatsapp_messages(phone, direction, created_at);
CREATE INDEX IF NOT EXISTS whatsapp_messages_created ON whatsapp_messages(created_at);
