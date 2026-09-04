-- Migration: 20260902130000_bookings_insurance_and_time_entries_status.sql
-- Description: Add insurance_status, cancellation_reason, penalty_amount to bookings, and expand time_entries_status_check to include Reported_Sick and No_Show.

-- 1. Bookings columns
ALTER TABLE public.bookings 
ADD COLUMN IF NOT EXISTS insurance_status VARCHAR NOT NULL DEFAULT 'Verified',
ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
ADD COLUMN IF NOT EXISTS penalty_amount NUMERIC NOT NULL DEFAULT 0;

-- 2. Update time_entries check constraint
ALTER TABLE public.time_entries DROP CONSTRAINT IF EXISTS time_entries_status_check;

ALTER TABLE public.time_entries 
ADD CONSTRAINT time_entries_status_check 
CHECK (status IN ('Active', 'Submitted', 'Pending', 'Pending_Verification', 'Verified', 'Disputed', 'Completed', 'Reported_Sick', 'No_Show'));
