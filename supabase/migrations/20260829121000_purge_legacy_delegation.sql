-- =============================================================================
-- Migration: purge_legacy_delegation
-- Timestamp: 20260829121000
-- Purpose: Schema additions required by docs/Legal.md
--   1. companies: DROP manager_delegation_id, delegate_employee_insurance_verification
-- =============================================================================

ALTER TABLE public.companies
    DROP COLUMN IF EXISTS manager_delegation_id,
    DROP COLUMN IF EXISTS delegate_employee_insurance_verification;
