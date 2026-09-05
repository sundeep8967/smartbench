-- =============================================================================
-- Migration: 20260905180000_acord_fallback_penalty_hours.sql
-- Purpose: Add configurable ACORD certificate penalty hours to companies and
--          snapshot column on bookings.
-- Standard constraint naming: companies_acord_fallback_penalty_hours_check
-- =============================================================================

-- 1. Add configurable ACORD Certificate penalty hours to companies (1 to 8 hours, default 4)
ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS acord_fallback_penalty_hours INTEGER NOT NULL DEFAULT 4;

-- 2. Add constraint ensuring hours are between 1 and 8
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'companies_acord_fallback_penalty_hours_check'
    ) THEN
        ALTER TABLE public.companies
            ADD CONSTRAINT companies_acord_fallback_penalty_hours_check
            CHECK (acord_fallback_penalty_hours >= 1 AND acord_fallback_penalty_hours <= 8);
    END IF;
END $$;

-- 3. Add snapshot column to bookings to record agreed penalty hours at checkout
ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS acord_fallback_penalty_hours_snapshot INTEGER;
