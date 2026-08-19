-- ==============================================================================
-- Table: public.role_certifications
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.role_certifications (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    role_id                        uuid                 NOT NULL,
    system_certification_id        uuid                 NOT NULL,
    created_at                     timestamp with time zone DEFAULT now(),
    CONSTRAINT role_certifications_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    CONSTRAINT role_certifications_system_certification_id_fkey FOREIGN KEY (system_certification_id) REFERENCES system_certifications(id) ON DELETE CASCADE,
    CONSTRAINT role_certifications_pkey PRIMARY KEY (id),
    CONSTRAINT role_certifications_role_id_system_certification_id_key UNIQUE (role_id, system_certification_id)
);

ALTER TABLE public.role_certifications ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.role_certifications
CREATE POLICY "Allow read access to role_certifications for all users" ON public.role_certifications
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Allow service_role full access on role_certifications" ON public.role_certifications
    FOR ALL
    TO TO   s  e  r  v  i  c  e  _  r  o  l  e
    USING (true);
