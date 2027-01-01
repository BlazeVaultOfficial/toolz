-- WhatsApp webhook idempotency and short-window rate limiting.
CREATE TABLE IF NOT EXISTS whatsapp_webhook_events (
  message_id TEXT PRIMARY KEY,
  sender_wa_id TEXT NOT NULL,
  command TEXT NOT NULL,
  received_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_webhook_sender_received
  ON whatsapp_webhook_events(sender_wa_id, received_at DESC);
