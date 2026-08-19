-- Standardize defaults and constraints between environments to canonical standard
-- 1. Ensure NOT NULL defaults on critical columns
UPDATE public.companies SET default_currency = 'USD' WHERE default_currency IS NULL;
ALTER TABLE public.companies ALTER COLUMN default_currency SET NOT NULL;
ALTER TABLE public.companies ALTER COLUMN default_currency SET DEFAULT 'USD';

UPDATE public.time_entries SET edit_audit_log = '[]'::jsonb WHERE edit_audit_log IS NULL;
ALTER TABLE public.time_entries ALTER COLUMN edit_audit_log SET NOT NULL;
ALTER TABLE public.time_entries ALTER COLUMN edit_audit_log SET DEFAULT '[]'::jsonb;

-- 2. Standardize check constraint naming conventions to <table>_<purpose>_check
DO $$ 
BEGIN
    -- bookings
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_date_range_check') THEN
        ALTER TABLE public.bookings RENAME CONSTRAINT bookings_date_range_check TO bookings_dates_check;
    END IF;

    -- work_orders
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_work_order_dates') THEN
        ALTER TABLE public.work_orders RENAME CONSTRAINT check_work_order_dates TO work_orders_dates_check;
    END IF;

    -- worker_availability
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'valid_availability_date_range') THEN
        ALTER TABLE public.worker_availability RENAME CONSTRAINT valid_availability_date_range TO worker_availability_dates_check;
    END IF;

    -- worker_certifications
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cert_name_check') THEN
        ALTER TABLE public.worker_certifications RENAME CONSTRAINT cert_name_check TO worker_certifications_name_check;
    END IF;

    -- users
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_email_or_mobile') THEN
        ALTER TABLE public.users RENAME CONSTRAINT check_email_or_mobile TO users_contact_check;
    END IF;
END $$;
