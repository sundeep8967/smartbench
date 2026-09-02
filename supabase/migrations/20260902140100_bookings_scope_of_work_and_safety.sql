-- Migration: 20260902140100_bookings_scope_of_work_and_safety.sql
-- Description: Add scope-of-work fields (§6 Legal.md) and safety_orientation_confirmed (§1 Row 11)

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS hired_role              TEXT,
  ADD COLUMN IF NOT EXISTS hired_sector            TEXT,
  ADD COLUMN IF NOT EXISTS hired_project_type      TEXT,
  ADD COLUMN IF NOT EXISTS safety_orientation_confirmed  BOOLEAN NOT NULL DEFAULT false;
