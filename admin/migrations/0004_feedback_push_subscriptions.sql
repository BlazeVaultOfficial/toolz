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
