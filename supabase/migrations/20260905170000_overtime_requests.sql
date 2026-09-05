-- Migration: Create overtime_requests table and extend time_entries
-- Description: Supports borrower-initiated, worker-approved overtime workflow with dual-mode Stripe payment processing.

-- 1. Create public.overtime_requests table
CREATE TABLE IF NOT EXISTS public.overtime_requests (
    id                             uuid                 DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    booking_id                     uuid                 NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    worker_id                      uuid                 NOT NULL REFERENCES public.users(id),
    borrower_company_id            uuid                 NOT NULL REFERENCES public.companies(id),
    requested_by                   uuid                 NOT NULL REFERENCES public.users(id),
    shift_date                     date                 NOT NULL DEFAULT CURRENT_DATE,
    requested_hours                numeric              NOT NULL,
    hourly_rate                    numeric              NOT NULL,
    overtime_rate                  numeric              NOT NULL,
    total_amount_cents             bigint               NOT NULL,
    service_fee_amount_cents       bigint               NOT NULL,
    worker_payout_amount_cents     bigint               NOT NULL,
    status                         VARCHAR              NOT NULL DEFAULT 'Pending_Worker_Approval',
    payment_status                 VARCHAR              NOT NULL DEFAULT 'Pending',
    payment_method_type            VARCHAR              NOT NULL DEFAULT 'Card_Full_Charge',
    stripe_payment_intent_id       text,
    notes                          text,
    approved_at                    timestamp with time zone,
    created_at                     timestamp with time zone NOT NULL DEFAULT now(),
    updated_at                     timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT overtime_requests_status_check CHECK (status IN ('Pending_Worker_Approval', 'Approved', 'Rejected', 'Cancelled', 'Completed')),
    CONSTRAINT overtime_requests_payment_status_check CHECK (payment_status IN ('Pending', 'Authorized', 'Captured', 'Failed', 'Refunded')),
    CONSTRAINT overtime_requests_payment_method_type_check CHECK (payment_method_type IN ('Card_Full_Charge', 'Escrow_Authorization'))
);

-- Enable RLS
ALTER TABLE public.overtime_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policies for overtime_requests
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'overtime_requests' AND policyname = 'overtime_requests_select_policy'
    ) THEN
        CREATE POLICY overtime_requests_select_policy ON public.overtime_requests
            FOR SELECT
            TO authenticated
            USING (
                worker_id = auth.uid()
                OR requested_by = auth.uid()
                OR borrower_company_id IN (
                    SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'Active'
                )
                OR booking_id IN (
                    SELECT id FROM public.bookings WHERE lender_company_id IN (
                        SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'Active'
                    )
                )
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'overtime_requests' AND policyname = 'overtime_requests_insert_policy'
    ) THEN
        CREATE POLICY overtime_requests_insert_policy ON public.overtime_requests
            FOR INSERT
            TO authenticated
            WITH CHECK (
                borrower_company_id IN (
                    SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'Active'
                )
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'overtime_requests' AND policyname = 'overtime_requests_update_policy'
    ) THEN
        CREATE POLICY overtime_requests_update_policy ON public.overtime_requests
            FOR UPDATE
            TO authenticated
            USING (
                worker_id = auth.uid()
                OR borrower_company_id IN (
                    SELECT company_id FROM public.company_members WHERE user_id = auth.uid() AND status = 'Active'
                )
            );
    END IF;
END $$;

-- 2. Extend time_entries table
ALTER TABLE public.time_entries
    ADD COLUMN IF NOT EXISTS overtime_request_id uuid REFERENCES public.overtime_requests(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_overtime boolean NOT NULL DEFAULT false;

-- Add index for efficient lookups
CREATE INDEX IF NOT EXISTS idx_overtime_requests_booking_date
    ON public.overtime_requests (booking_id, shift_date);

CREATE INDEX IF NOT EXISTS idx_overtime_requests_worker_status
    ON public.overtime_requests (worker_id, status);

CREATE INDEX IF NOT EXISTS idx_time_entries_overtime_req
    ON public.time_entries (overtime_request_id);
