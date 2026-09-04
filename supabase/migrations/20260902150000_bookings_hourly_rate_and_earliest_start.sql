-- Migration: 20260902150000_bookings_hourly_rate_and_earliest_start.sql
-- Description: Add marketplace_hourly_rate and earliest_start_at to bookings table.
--   - marketplace_hourly_rate: the all-inclusive billing rate agreed at checkout
--     (used by fallback-insurance-deadline cron to compute accurate penalty amounts).
--   - earliest_start_at: the computed earliest possible arrival timestamp
--     (MAX(Search Time, BH Start) + 30m SLA + notice_hours), stored at checkout.

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS marketplace_hourly_rate  NUMERIC,
  ADD COLUMN IF NOT EXISTS earliest_start_at        TIMESTAMP WITH TIME ZONE;
