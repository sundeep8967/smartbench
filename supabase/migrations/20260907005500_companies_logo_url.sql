-- =============================================================================
-- Migration: 20260907005500_companies_logo_url.sql
-- Purpose: Add logo_url column to public.companies for company profile branding
-- =============================================================================

ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS logo_url TEXT;
