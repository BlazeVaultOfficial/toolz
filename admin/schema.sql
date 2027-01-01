-- Toolz Admin Studio D1 schema
-- Run this SQL against the D1 database bound to Pages Functions as DB.

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('owner','admin')),
  created_by INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expiry ON admin_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_id);

CREATE TABLE IF NOT EXISTS tools (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Utilities',
  icon TEXT NOT NULL DEFAULT '🧰',
  html TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0,1)),
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tools_public ON tools(published, created_at);

 
-- Maintenance rules. A single site rule and one active rule per page are supported.
CREATE TABLE IF NOT EXISTS maintenance_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL CHECK (scope IN ('site','page')),
  page_path TEXT,
  screen_type TEXT NOT NULL CHECK (screen_type IN ('maintenance','deactivated')),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((scope='site' AND page_path IS NULL) OR (scope='page' AND page_path IS NOT NULL)),
  FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_maintenance_one_site ON maintenance_rules(scope) WHERE scope='site';
CREATE UNIQUE INDEX IF NOT EXISTS idx_maintenance_one_page ON maintenance_rules(page_path) WHERE scope='page';
CREATE INDEX IF NOT EXISTS idx_maintenance_enabled ON maintenance_rules(enabled, scope);

-- Toolz optional per-tool feedback
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_slug TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '' CHECK (length(comment) <= 300),
  visitor_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewed','archived')),
  reply TEXT NOT NULL DEFAULT '',
  replied_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_tool_created ON feedback(tool_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_status_created ON feedback(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_visitor_created ON feedback(visitor_hash, created_at DESC);

-- Store anonymous browser push subscriptions for private feedback replies.
CREATE TABLE IF NOT EXISTS feedback_push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_hash TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedback_push_visitor ON feedback_push_subscriptions(visitor_hash);

-- Idempotency and short-window rate limiting for the WhatsApp CMS webhook.
CREATE TABLE IF NOT EXISTS whatsapp_webhook_events (
  message_id TEXT PRIMARY KEY,
  sender_wa_id TEXT NOT NULL,
  command TEXT NOT NULL,
  received_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_webhook_sender_received
  ON whatsapp_webhook_events(sender_wa_id, received_at DESC);

-- One-time confirmation codes and audit history for WhatsApp tool visibility controls.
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

-- Expiring state for guided, selection-first WhatsApp CMS forms.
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
