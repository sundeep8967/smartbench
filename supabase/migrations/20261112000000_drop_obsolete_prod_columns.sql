-- Migration: Drop Obsolete Legacy Columns from Production to Align with Master Schema
-- Canonical Schema (supabase/schema.sql) defines:
-- 1. account_health_ledger: uses score_delta, score_before, score_after. Drop obsolete change_amount.
-- 2. booking_shifts: uses start_time, end_time, cancellation_reason_code, attendance_confirmed_at. Drop obsolete legacy columns.

DO $$
BEGIN
    -- 1. account_health_ledger: drop obsolete change_amount column
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'account_health_ledger'
          AND column_name = 'change_amount'
    ) THEN
        ALTER TABLE public.account_health_ledger DROP COLUMN change_amount;
    END IF;

    -- 2. booking_shifts: drop obsolete duplicate columns
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'booking_shifts'
          AND column_name = 'shift_start_time'
    ) THEN
        ALTER TABLE public.booking_shifts DROP COLUMN shift_start_time;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'booking_shifts'
          AND column_name = 'shift_end_time'
    ) THEN
        ALTER TABLE public.booking_shifts DROP COLUMN shift_end_time;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'booking_shifts'
          AND column_name = 'cancellation_reason'
    ) THEN
        ALTER TABLE public.booking_shifts DROP COLUMN cancellation_reason;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'booking_shifts'
          AND column_name = 'checked_in_at'
    ) THEN
        ALTER TABLE public.booking_shifts DROP COLUMN checked_in_at;
    END IF;
END $$;
