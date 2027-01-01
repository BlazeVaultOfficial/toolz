-- Add private visitor-visible replies to feedback.
ALTER TABLE feedback ADD COLUMN reply TEXT NOT NULL DEFAULT '';
ALTER TABLE feedback ADD COLUMN replied_at INTEGER;
