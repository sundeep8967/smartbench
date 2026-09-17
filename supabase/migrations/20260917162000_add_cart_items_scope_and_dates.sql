-- Migration: Add scope of work and selected dates to cart_items
-- UTC Timestamp: 20260917162000

ALTER TABLE public.cart_items
  ADD COLUMN IF NOT EXISTS booking_type VARCHAR DEFAULT 'Short-Term',
  ADD COLUMN IF NOT EXISTS role_title text,
  ADD COLUMN IF NOT EXISTS specialty text,
  ADD COLUMN IF NOT EXISTS sector text,
  ADD COLUMN IF NOT EXISTS project_type text,
  ADD COLUMN IF NOT EXISTS selected_dates jsonb NOT NULL DEFAULT '[]'::jsonb;
