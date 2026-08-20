-- ==============================================================================
-- Table: public.time_entries
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.time_entries (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    booking_id                     uuid,
    project_id                     uuid,
    clock_in                       timestamp with time zone DEFAULT now()                  NOT NULL,
    clock_out                      timestamp with time zone,
    break_start                    timestamp with time zone,
    break_end                      timestamp with time zone,
    total_break_minutes            integer              DEFAULT 0,
    status                         VARCHAR              DEFAULT 'Active'::character varying NOT NULL,
    gps_clock_in                   jsonb,
    gps_clock_out                  jsonb,
    notes                          text,
    created_at                     timestamp with time zone DEFAULT now(),
    updated_at                     timestamp with time zone DEFAULT now(),
    auto_approval_at               timestamp with time zone,
    payout_released                boolean              DEFAULT false                  NOT NULL,
    payout_amount                  bigint,
    stripe_transfer_id             text,
    verified_at                    timestamp with time zone,
    verified_by                    uuid,
    project_photo_url              text,
    travel_duration_minutes        integer              DEFAULT 0                      NOT NULL,
    is_draft                       boolean              DEFAULT false                  NOT NULL,
    submitted_at                   timestamp with time zone,
    travel_start                   timestamp with time zone,
    system_clock_in                timestamp with time zone,
    system_clock_out               timestamp with time zone,
    edit_audit_log                 jsonb                DEFAULT '[]'::jsonb            NOT NULL,
    CONSTRAINT time_entries_status_check CHECK (((status)::text = ANY (ARRAY['Active'::text, 'Pending'::text, 'Pending_Verification'::text, 'Verified'::text, 'Disputed'::text, 'Completed'::text]))),
    CONSTRAINT time_entries_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id),
    CONSTRAINT time_entries_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT time_entries_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT time_entries_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id),
    CONSTRAINT time_entries_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES auth.users(id),
    CONSTRAINT time_entries_pkey PRIMARY KEY (id)
);

ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.time_entries
CREATE POLICY "Company admins view time entries" ON public.time_entries
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = time_entries.company_id)))));

CREATE POLICY "Users manage own time entries" ON public.time_entries
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING ((auth.uid() = user_id));
