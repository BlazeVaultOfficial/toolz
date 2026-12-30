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
