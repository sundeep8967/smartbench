-- Migration: Add tier column to role_certifications
-- Two-tier credential model:
--   required = mandatory / legally required or job-essential
--   optional = recommended / preferred / bonus skill or equipment add-on
--
-- Stored on role_certifications (not system_certifications) because the same credential
-- can be Required for one role (e.g. OSHA 10 for Hazmat) but Optional for another
-- (e.g. OSHA 10 for Laborer).

ALTER TABLE public.role_certifications
    ADD COLUMN IF NOT EXISTS tier VARCHAR NOT NULL DEFAULT 'optional'
    CONSTRAINT role_certifications_tier_check CHECK (tier IN ('required', 'optional'));

COMMENT ON COLUMN public.role_certifications.tier IS
    'required = mandatory to work this role; optional = bonus/recommended skill or equipment';
