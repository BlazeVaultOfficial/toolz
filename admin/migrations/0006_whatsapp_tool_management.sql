-- Confirmed WhatsApp tool visibility actions and audit history.
CREATE TABLE IF NOT EXISTS whatsapp_tool_action_confirmations (
  id TEXT PRIMARY KEY,
  sender_wa_id TEXT NOT NULL,
  tool_slug TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('hide','show')),
  requested_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_tool_confirm_sender_expiry
  ON whatsapp_tool_action_confirmations(sender_wa_id, expires_at);

CREATE TABLE IF NOT EXISTS whatsapp_tool_action_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_wa_id TEXT NOT NULL,
  admin_id INTEGER NOT NULL,
  tool_slug TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('hide','show')),
  result TEXT NOT NULL CHECK (result IN ('success','failed')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_tool_action_log_created
  ON whatsapp_tool_action_log(created_at DESC);
