-- Migration: Add home_street_address and home_formatted_address to worker_profiles
-- UTC Timestamp: 20261003233500

ALTER TABLE public.worker_profiles
  ADD COLUMN IF NOT EXISTS home_street_address TEXT,
  ADD COLUMN IF NOT EXISTS home_formatted_address TEXT;
