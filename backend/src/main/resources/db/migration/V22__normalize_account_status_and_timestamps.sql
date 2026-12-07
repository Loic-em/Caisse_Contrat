UPDATE user_accounts
SET approval_status = CASE
        WHEN approval_status = 'APPROVED' THEN 'ACTIVE'
        WHEN approval_status IS NULL AND active THEN 'ACTIVE'
        WHEN approval_status IS NULL THEN 'DISABLED'
        ELSE approval_status
    END
WHERE approval_status = 'APPROVED' OR approval_status IS NULL;

ALTER TABLE user_accounts
    ALTER COLUMN approval_status SET DEFAULT 'ACTIVE';

ALTER TABLE user_accounts
    ALTER COLUMN approval_status TYPE VARCHAR(24);

ALTER TABLE user_accounts
    ALTER COLUMN validated_at TYPE TIMESTAMP WITH TIME ZONE
    USING validated_at AT TIME ZONE 'UTC';

ALTER TABLE notifications
    ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE
    USING created_at AT TIME ZONE 'UTC';
