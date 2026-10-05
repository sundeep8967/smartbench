-- Migration: SmartBench Cancellation, Disruption & Reliability Policy Schema
--
-- Implements:
-- 1. Cancellation Tiers (Levels 1-6 with customizable percentages across 5 time-to-start windows)
-- 2. Account Health Scores (0-100) & Audit Ledger (+1 per completed shift, -5, -15, -25 deductions)
-- 3. Notification Hours on Companies (must encompass business hours)
-- 4. Booking extensions (Weather-dependent flags & categories, cancellation tier snapshot, 4-hour contest holds, lender late fee hold intent)
-- 5. Booking Shifts table for granular shift-level schedules, check-ins, attendance confirmations, and cancellations
-- 6. Disruption and Contest events log

-- 1. CANCELLATION TIERS TABLE
CREATE TABLE IF NOT EXISTS public.cancellation_tiers (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL UNIQUE,               -- e.g. 'Level 1', 'Level 2', ..., 'Level 6'
    tier_level                     integer              NOT NULL UNIQUE,
    fee_pct_lt_12h                 numeric              NOT NULL DEFAULT 50,           -- <12h
    fee_pct_12_24h                 numeric              NOT NULL DEFAULT 0,            -- 12-24h
    fee_pct_24_48h                 numeric              NOT NULL DEFAULT 0,            -- 24-48h
    fee_pct_48_72h                 numeric              NOT NULL DEFAULT 0,            -- 48-72h
    fee_pct_gt_72h                 numeric              NOT NULL DEFAULT 0,            -- >72h
    recall_notice_window           VARCHAR              NOT NULL DEFAULT '12h_to_24h', -- First window where fee is 0% from >72h inward
    is_active                      boolean              DEFAULT true                   NOT NULL,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    updated_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT cancellation_tiers_pkey PRIMARY KEY (id)
);

ALTER TABLE public.cancellation_tiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active cancellation tiers"
    ON public.cancellation_tiers FOR SELECT
    USING (is_active = true);

-- Seed standard cancellation tiers if not present
INSERT INTO public.cancellation_tiers (name, tier_level, fee_pct_lt_12h, fee_pct_12_24h, fee_pct_24_48h, fee_pct_48_72h, fee_pct_gt_72h, recall_notice_window)
VALUES
    ('Level 1', 1, 25, 0, 0, 0, 0, '12h_to_24h'),
    ('Level 2', 2, 50, 0, 0, 0, 0, '12h_to_24h'),
    ('Level 3', 3, 50, 25, 0, 0, 0, '24h_to_48h'),
    ('Level 4', 4, 50, 50, 0, 0, 0, '48h_to_72h'),
    ('Level 5', 5, 50, 50, 25, 0, 0, 'gt_72h'),
    ('Level 6', 6, 75, 50, 50, 25, 0, 'gt_72h')
ON CONFLICT (name) DO NOTHING;

-- 2. EXTEND COMPANIES TABLE
ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS cancellation_tier_id uuid REFERENCES public.cancellation_tiers(id),
    ADD COLUMN IF NOT EXISTS account_health_score integer NOT NULL DEFAULT 100,
    ADD COLUMN IF NOT EXISTS notification_hours_start time without time zone NOT NULL DEFAULT '05:00:00',
    ADD COLUMN IF NOT EXISTS notification_hours_end time without time zone NOT NULL DEFAULT '18:00:00';

-- Defensive check constraint for health score 0-100
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'companies_account_health_score_check'
    ) THEN
        ALTER TABLE public.companies
            ADD CONSTRAINT companies_account_health_score_check
            CHECK (account_health_score >= 0 AND account_health_score <= 100);
    END IF;
END $$;

-- 3. EXTEND BOOKINGS TABLE
ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS cancellation_tier_snapshot jsonb,
    ADD COLUMN IF NOT EXISTS weather_dependent boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS weather_categories text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS lender_late_fee_hold_payment_intent_id text,
    ADD COLUMN IF NOT EXISTS lender_late_fee_hold_status VARCHAR NOT NULL DEFAULT 'None',
    ADD COLUMN IF NOT EXISTS disruption_status VARCHAR NOT NULL DEFAULT 'None',
    ADD COLUMN IF NOT EXISTS contest_deadline_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS contest_details jsonb;

-- 4. TABLE: public.account_health_ledger
CREATE TABLE IF NOT EXISTS public.account_health_ledger (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    booking_id                     uuid,
    user_id                        uuid,                                               -- At-fault user if known
    event_type                     VARCHAR              NOT NULL,                       -- e.g. 'Completed_Shift', 'Early_Cancellation', 'Late_Cancellation', 'Unexcused_Departure', 'No_Show', 'Dismissed_For_Cause'
    score_delta                    integer              NOT NULL,                       -- e.g. +1, -5, -15, -25
    score_before                   integer              NOT NULL,
    score_after                    integer              NOT NULL,
    reason                         text,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT account_health_ledger_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT account_health_ledger_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id),
    CONSTRAINT account_health_ledger_pkey PRIMARY KEY (id)
);

ALTER TABLE public.account_health_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Companies can view their own health ledger"
    ON public.account_health_ledger FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'Active'
        )
    );

-- 5. TABLE: public.booking_shifts (Granular Shift Records & Financial Settlement Tracking)
CREATE TABLE IF NOT EXISTS public.booking_shifts (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    booking_id                     uuid                 NOT NULL,
    shift_date                     date                 NOT NULL,
    start_time                     time without time zone NOT NULL,
    end_time                       time without time zone NOT NULL,
    scheduled_hours                numeric              NOT NULL DEFAULT 8,
    actual_hours_worked            numeric              NOT NULL DEFAULT 0,
    status                         VARCHAR              NOT NULL DEFAULT 'Scheduled',   -- 'Scheduled', 'Attendance_Confirmed', 'Clocked_In', 'Completed', 'Cancelled', 'Disrupted', 'No_Show'
    cancelled_at                   timestamp with time zone,
    cancelled_by                   uuid,
    cancellation_reason_code       VARCHAR,
    cancellation_fault             VARCHAR,                                             -- 'borrower', 'lender', 'worker', 'no_fault'
    fee_percentage                 numeric              DEFAULT 0,
    shift_labor_value_cents        bigint               NOT NULL DEFAULT 0,
    refund_amount_cents            bigint               NOT NULL DEFAULT 0,
    penalty_amount_cents           bigint               NOT NULL DEFAULT 0,
    is_weather_flagged             boolean              NOT NULL DEFAULT false,
    contest_deadline_at            timestamp with time zone,
    attendance_confirmed_at        timestamp with time zone,
    supervisor_clock_in_at         timestamp with time zone,
    worker_clock_in_at             timestamp with time zone,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    updated_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT booking_shifts_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT booking_shifts_pkey PRIMARY KEY (id)
);

ALTER TABLE public.booking_shifts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Companies can view shifts for their bookings"
    ON public.booking_shifts FOR SELECT
    USING (
        booking_id IN (
            SELECT id FROM public.bookings
            WHERE borrower_company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'Active')
               OR lender_company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'Active')
        )
    );

-- 6. INDEXES FOR HIGH-THROUGHPUT QUERIES
CREATE INDEX IF NOT EXISTS idx_booking_shifts_booking_id ON public.booking_shifts(booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_shifts_shift_date ON public.booking_shifts(shift_date);
CREATE INDEX IF NOT EXISTS idx_account_health_ledger_company_id ON public.account_health_ledger(company_id);
CREATE INDEX IF NOT EXISTS idx_companies_health_score ON public.companies(account_health_score);
