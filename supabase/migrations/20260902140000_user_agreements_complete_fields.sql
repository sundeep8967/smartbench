-- Migration: 20260902140000_user_agreements_complete_fields.sql
-- Description: Add all missing fields required by Legal.md §1C schema spec:
--   signature_hash, document_version, document_hash, typed_name,
--   signer_role, company_id, booking_id, designee_name

ALTER TABLE public.user_agreements
  ADD COLUMN IF NOT EXISTS signature_hash          TEXT,
  ADD COLUMN IF NOT EXISTS document_version        TEXT,
  ADD COLUMN IF NOT EXISTS document_hash           TEXT,
  ADD COLUMN IF NOT EXISTS typed_name              TEXT,
  ADD COLUMN IF NOT EXISTS signer_role             TEXT,
  ADD COLUMN IF NOT EXISTS company_id              UUID REFERENCES public.companies(id),
  ADD COLUMN IF NOT EXISTS booking_id              UUID REFERENCES public.bookings(id),
  ADD COLUMN IF NOT EXISTS designee_name           TEXT;
