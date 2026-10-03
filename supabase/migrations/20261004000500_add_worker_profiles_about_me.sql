-- Migration: Add about_me to worker_profiles
-- UTC Timestamp: 20261004000500

ALTER TABLE public.worker_profiles
  ADD COLUMN IF NOT EXISTS about_me TEXT;
