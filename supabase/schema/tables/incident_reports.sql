-- ==============================================================================
-- Table: public.incident_reports
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.incident_reports (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    booking_id                     uuid                 NOT NULL,
    reported_by                    uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    severity                       incident_severity    NOT NULL,
    type                           incident_type        NOT NULL,
    notes                          text                 NOT NULL,
    photo_urls                     ARRAY                DEFAULT '{}'::text[],
    created_at                     timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at                     timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT incident_reports_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id),
    CONSTRAINT incident_reports_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT incident_reports_reported_by_fkey FOREIGN KEY (reported_by) REFERENCES users(id),
    CONSTRAINT incident_reports_pkey PRIMARY KEY (id)
);

ALTER TABLE public.incident_reports ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.incident_reports
CREATE POLICY "Users can insert incident reports for their company" ON public.incident_reports
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((company_id = (current_setting('app.current_company_id'::text, true))::uuid));

CREATE POLICY "Users can update incident reports for their company" ON public.incident_reports
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((company_id = (current_setting('app.current_company_id'::text, true))::uuid));

CREATE POLICY "Users can view incident reports for their company" ON public.incident_reports
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((company_id = (current_setting('app.current_company_id'::text, true))::uuid));
