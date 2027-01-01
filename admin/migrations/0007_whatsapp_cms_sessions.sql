CREATE TABLE IF NOT EXISTS whatsapp_cms_sessions (
  sender_wa_id TEXT PRIMARY KEY,
  flow TEXT NOT NULL,
  step TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_cms_sessions_expiry
  ON whatsapp_cms_sessions(expires_at);
