-- ==============================================================================
-- Table: public.bookings
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.bookings (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    project_id                     uuid                 NOT NULL,
    worker_id                      uuid                 NOT NULL,
    borrower_company_id            uuid                 NOT NULL,
    lender_company_id              uuid                 NOT NULL,
    start_date                     date                 NOT NULL,
    end_date                       date                 NOT NULL,
    status                         VARCHAR              NOT NULL,
    funded_period_end              TIMESTAMP,
    payment_type                   VARCHAR              NOT NULL,
    currency_code                  VARCHAR              DEFAULT 'USD'::character varying NOT NULL,
    total_amount                   bigint               DEFAULT 0                      NOT NULL,
    service_fee_amount             bigint               DEFAULT 0                      NOT NULL,
    worker_payout_amount           bigint               DEFAULT 0                      NOT NULL,
    termination_notice_days        integer,
    cancelled_at                   TIMESTAMP,
    cancelled_by                   uuid,
    primary_site_contact_id        uuid,
    ot_terms_snapshot              jsonb,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    work_order_id                  uuid,
    stripe_payment_intent_id       text,
    booking_type                   VARCHAR              DEFAULT 'Short-Term'::character varying,
    shift_start_time               TIME,
    shift_end_time                 TIME,
    CONSTRAINT bookings_dates_check CHECK ((end_date >= start_date)),
    CONSTRAINT bookings_borrower_company_id_fkey FOREIGN KEY (borrower_company_id) REFERENCES companies(id),
    CONSTRAINT bookings_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES users(id),
    CONSTRAINT bookings_lender_company_id_fkey FOREIGN KEY (lender_company_id) REFERENCES companies(id),
    CONSTRAINT bookings_primary_site_contact_id_fkey FOREIGN KEY (primary_site_contact_id) REFERENCES users(id),
    CONSTRAINT bookings_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT bookings_work_order_id_fkey FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
    CONSTRAINT bookings_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT bookings_pkey PRIMARY KEY (id)
);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.bookings
CREATE POLICY "Users can view relevant bookings" ON public.bookings
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (((worker_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.company_id = bookings.borrower_company_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text)))) OR (EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.company_id = bookings.lender_company_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text))))));
