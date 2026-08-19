-- Migration: Drop legacy certifications JSONB column from worker_profiles
-- Reason: Certifications are now stored relationally in worker_certifications table.
-- All code references have been migrated. This column is no longer read or written.

ALTER TABLE public.worker_profiles
DROP COLUMN IF EXISTS certifications;
