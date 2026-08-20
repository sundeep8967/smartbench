-- ==============================================================================
-- Table: public.system_logs
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.system_logs (
    id                             uuid                 DEFAULT uuid_generate_v4()     NOT NULL,
    level                          text                 NOT NULL,
    service                        text                 NOT NULL,
    message                        text                 NOT NULL,
    metadata                       jsonb,
    resolved                       boolean              DEFAULT false,
    created_at                     timestamp with time zone DEFAULT now()                  NOT NULL,
    CONSTRAINT system_logs_level_check CHECK ((level = ANY (ARRAY['info'::text, 'warning'::text, 'error'::text, 'critical'::text]))),
    CONSTRAINT system_logs_pkey PRIMARY KEY (id)
);

ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.system_logs
CREATE POLICY "Service roles can insert system logs" ON public.system_logs
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK (true);

CREATE POLICY "SuperAdmins can update system logs" ON public.system_logs
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.roles ? 'superadmin'::text)))))
    WITH CHECK ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.roles ? 'superadmin'::text)))));

CREATE POLICY "SuperAdmins can view all system logs" ON public.system_logs
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.roles ? 'superadmin'::text)))));
