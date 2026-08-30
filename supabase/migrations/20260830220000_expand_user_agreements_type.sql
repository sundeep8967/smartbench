-- Migration: 20260830220000_expand_user_agreements_type.sql
-- Description: Expand user_agreements.agreement_type from VARCHAR(50) to TEXT to support full secondment agreement identifiers

ALTER TABLE public.user_agreements ALTER COLUMN agreement_type TYPE TEXT;
