-- Rattachement à une demande et clé d'unicité des rappels automatiques.
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS related_request_id VARCHAR(255);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS dedup_key VARCHAR(200);
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_dedup_key ON notifications (dedup_key);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications (recipient_email, created_at);