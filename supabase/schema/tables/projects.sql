-- ==============================================================================
-- Table: public.projects
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.projects (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    address                        text                 NOT NULL,
    timezone                       VARCHAR              NOT NULL,
    jurisdiction_id                uuid,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    name                           VARCHAR              DEFAULT 'Untitled Project'::character varying NOT NULL,
    daily_start_time               TIME,
    meeting_location_type          VARCHAR              DEFAULT 'Front of House'::character varying,
    meeting_instructions           text,
    lat                            DOUBLE PRECISION,
    lng                            DOUBLE PRECISION,
    project_description            text,
    minimum_shift_length_hours     integer,
    city                           VARCHAR,
    state                          VARCHAR,
    zip                            VARCHAR,
    required_attire                VARCHAR              DEFAULT 'Street Clothes'::character varying,
    required_attire_details        text,
    CONSTRAINT projects_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT projects_jurisdiction_id_fkey FOREIGN KEY (jurisdiction_id) REFERENCES jurisdictions(id),
    CONSTRAINT projects_pkey PRIMARY KEY (id)
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.projects
CREATE POLICY "Company members can delete projects" ON public.projects
    FOR DELETE
    TO authenticated
    USING ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

CREATE POLICY "Company members can insert projects" ON public.projects
    FOR INSERT
    TO authenticated
    WITH CHECK ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

CREATE POLICY "Company members can update projects" ON public.projects
    FOR UPDATE
    TO authenticated
    USING ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

CREATE POLICY "Company members can view their projects" ON public.projects
    FOR SELECT
    TO authenticated
    USING ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

CREATE POLICY "Workers can view booked projects" ON public.projects
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM bookings
  WHERE ((bookings.project_id = projects.id) AND (bookings.worker_id = auth.uid()) AND ((bookings.status)::text = ANY ((ARRAY['Confirmed'::character varying, 'Active'::character varying])::text[]))))));
