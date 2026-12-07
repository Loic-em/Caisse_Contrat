ALTER TABLE user_accounts
    ADD COLUMN IF NOT EXISTS approval_status VARCHAR(32) NOT NULL DEFAULT 'APPROVED';

ALTER TABLE user_accounts
    ADD COLUMN IF NOT EXISTS validated_by_id UUID NULL;

ALTER TABLE user_accounts
    ADD COLUMN IF NOT EXISTS validated_at TIMESTAMP NULL;

ALTER TABLE user_accounts
    ADD COLUMN IF NOT EXISTS rejection_reason VARCHAR(1000) NULL;

ALTER TABLE user_accounts
    ADD CONSTRAINT fk_user_accounts_validated_by
    FOREIGN KEY (validated_by_id)
    REFERENCES user_accounts(id);

UPDATE user_accounts
SET approval_status = 'APPROVED'
WHERE approval_status IS NULL;