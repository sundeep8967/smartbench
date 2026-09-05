-- Migration: user_agreements forensic audit trail hardening
-- Adds signer_email and converts timestamp to TIMESTAMPTZ (unambiguous UTC)
-- WHO:   user_id, typed_name, signer_email
-- WHEN:  timestamp (TIMESTAMPTZ)
-- WHAT:  document_version, document_hash (SHA-256 of body text shown)
-- WHERE: ip_address, user_agent

ALTER TABLE user_agreements
    ADD COLUMN IF NOT EXISTS signer_email TEXT;

ALTER TABLE user_agreements
    ALTER COLUMN timestamp TYPE TIMESTAMPTZ
    USING timestamp AT TIME ZONE 'UTC';

ALTER TABLE user_agreements
    ALTER COLUMN timestamp SET DEFAULT NOW();
