ALTER TABLE links ADD COLUMN expires_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_links_expiration ON links(expires_at);
