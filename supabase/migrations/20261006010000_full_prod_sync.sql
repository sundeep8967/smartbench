-- ============================================================================
-- FULL DEV -> PROD SYNC MIGRATION
-- Brings Production (wsfvkzwkoeernbftbqat) into 100% parity with Dev (fgiiiaaladescndihyqn)
-- ============================================================================

-- 1. CANCELLATION TIERS TABLE
CREATE TABLE IF NOT EXISTS public.cancellation_tiers (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL UNIQUE,
    tier_level                     integer              NOT NULL UNIQUE,
    fee_pct_lt_12h                 numeric              NOT NULL DEFAULT 50,
    fee_pct_12_24h                 numeric              NOT NULL DEFAULT 0,
    fee_pct_24_48h                 numeric              NOT NULL DEFAULT 0,
    fee_pct_48_72h                 numeric              NOT NULL DEFAULT 0,
    fee_pct_gt_72h                 numeric              NOT NULL DEFAULT 0,
    recall_notice_window           VARCHAR              NOT NULL DEFAULT '12h_to_24h',
    is_active                      boolean              DEFAULT true                   NOT NULL,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    updated_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT cancellation_tiers_pkey PRIMARY KEY (id)
);

ALTER TABLE public.cancellation_tiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active cancellation tiers" ON public.cancellation_tiers;
CREATE POLICY "Anyone can view active cancellation tiers"
    ON public.cancellation_tiers FOR SELECT
    USING (is_active = true);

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

-- 3. ACCOUNT HEALTH LEDGER TABLE
CREATE TABLE IF NOT EXISTS public.account_health_ledger (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    change_amount                  integer              NOT NULL,
    score_after                    integer              NOT NULL,
    reason                         VARCHAR              NOT NULL,
    booking_id                     uuid                 REFERENCES public.bookings(id) ON DELETE SET NULL,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT account_health_ledger_pkey PRIMARY KEY (id)
);

ALTER TABLE public.account_health_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Company members can view own health ledger" ON public.account_health_ledger;
CREATE POLICY "Company members can view own health ledger"
    ON public.account_health_ledger FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM public.company_members WHERE user_id = auth.uid()
        )
    );

-- 4. EXTEND BOOKINGS TABLE
ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS weather_dependent boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS weather_categories text[] DEFAULT '{}'::text[],
    ADD COLUMN IF NOT EXISTS cancellation_tier_snapshot jsonb,
    ADD COLUMN IF NOT EXISTS disruption_status VARCHAR,
    ADD COLUMN IF NOT EXISTS contest_deadline_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS contest_details jsonb,
    ADD COLUMN IF NOT EXISTS lender_late_fee_hold_payment_intent_id VARCHAR,
    ADD COLUMN IF NOT EXISTS lender_late_fee_hold_status VARCHAR DEFAULT 'None';

-- 5. BOOKING SHIFTS TABLE
CREATE TABLE IF NOT EXISTS public.booking_shifts (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    booking_id                     uuid                 NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    shift_date                     date                 NOT NULL,
    shift_start_time               time without time zone NOT NULL,
    shift_end_time                 time without time zone NOT NULL,
    status                         VARCHAR              NOT NULL DEFAULT 'Scheduled',
    checked_in_at                  timestamp with time zone,
    attendance_confirmed_at        timestamp with time zone,
    cancellation_reason            VARCHAR,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    updated_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT booking_shifts_pkey PRIMARY KEY (id)
);

ALTER TABLE public.booking_shifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parties can view their booking shifts" ON public.booking_shifts;
CREATE POLICY "Parties can view their booking shifts"
    ON public.booking_shifts FOR SELECT
    USING (
        booking_id IN (
            SELECT id FROM public.bookings
            WHERE borrower_company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid())
               OR lender_company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid())
               OR worker_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Parties can manage their booking shifts" ON public.booking_shifts;
CREATE POLICY "Parties can manage their booking shifts"
    ON public.booking_shifts FOR ALL
    USING (
        booking_id IN (
            SELECT id FROM public.bookings
            WHERE borrower_company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid())
               OR lender_company_id IN (SELECT company_id FROM public.company_members WHERE user_id = auth.uid())
               OR worker_id = auth.uid()
        )
    );

CREATE INDEX IF NOT EXISTS idx_booking_shifts_booking_id ON public.booking_shifts(booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_shifts_shift_date ON public.booking_shifts(shift_date);
CREATE INDEX IF NOT EXISTS idx_account_health_ledger_company_id ON public.account_health_ledger(company_id);
