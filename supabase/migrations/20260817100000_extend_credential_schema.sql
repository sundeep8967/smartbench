-- Migration: Extend credential schema for 5-section taxonomy
-- Per credential-taxonomy-brief.md (Approved for Implementation)

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Add credential_type enum
-- ─────────────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE credential_type AS ENUM (
    'license',
    'trade_cert',
    'training_cert',
    'equipment',
    'designation'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. system_certifications: make trade_id / role_id nullable
--    (currently NOT NULL — blocks global certs like OSHA 10 that apply to all trades)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.system_certifications
  ALTER COLUMN trade_id DROP NOT NULL,
  ALTER COLUMN role_id  DROP NOT NULL;

-- Add credential_type to system_certifications
ALTER TABLE public.system_certifications
  ADD COLUMN IF NOT EXISTS credential_type credential_type NOT NULL DEFAULT 'training_cert';

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. worker_certifications: extend with full credential fields
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.worker_certifications
  ADD COLUMN IF NOT EXISTS credential_type     credential_type NOT NULL DEFAULT 'training_cert',
  ADD COLUMN IF NOT EXISTS cert_number         VARCHAR(100),
  ADD COLUMN IF NOT EXISTS issuing_org         VARCHAR(200),
  ADD COLUMN IF NOT EXISTS issue_date          DATE,
  ADD COLUMN IF NOT EXISTS verified            BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS years_experience    INTEGER,
  ADD COLUMN IF NOT EXISTS appointing_employer VARCHAR(200);
