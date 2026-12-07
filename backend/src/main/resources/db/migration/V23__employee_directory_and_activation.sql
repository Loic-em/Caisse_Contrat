CREATE SEQUENCE employee_id_seq START WITH 1;

SELECT setval(
    'employee_id_seq',
    COALESCE((
        SELECT MAX(SUBSTRING(employee_id FROM 6 FOR 3)::INTEGER)
        FROM user_accounts
        WHERE employee_id ~ '^DIGIN[0-9]{3}[A-Z]$'
    ), 0) + 1,
    false
);

ALTER TABLE user_accounts
    ADD COLUMN archived_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE employment_contracts
    ADD COLUMN archived_at TIMESTAMP WITH TIME ZONE;

CREATE TABLE employee_photos (
    account_id UUID PRIMARY KEY REFERENCES user_accounts (id) ON DELETE CASCADE,
    photo_data BYTEA NOT NULL,
    photo_content_type VARCHAR(32) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE account_activation_tokens (
    token_hash VARCHAR(64) PRIMARY KEY,
    account_id UUID NOT NULL UNIQUE REFERENCES user_accounts (id),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_account_activation_tokens_expires_at
    ON account_activation_tokens (expires_at);

CREATE TABLE application_audit_events (
    id UUID PRIMARY KEY,
    actor_id UUID NOT NULL REFERENCES user_accounts (id),
    event_type VARCHAR(32) NOT NULL,
    action VARCHAR(48) NOT NULL,
    reference VARCHAR(160),
    details VARCHAR(500),
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_application_audit_events_occurred_at
    ON application_audit_events (occurred_at DESC);
