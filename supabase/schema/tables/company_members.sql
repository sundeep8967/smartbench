-- ==============================================================================
-- Table: public.company_members
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.company_members (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    roles                          jsonb                DEFAULT '[]'::jsonb            NOT NULL,
    status                         VARCHAR              DEFAULT 'Invited'::character varying NOT NULL,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    is_primary_company             boolean              DEFAULT true                   NOT NULL,
    CONSTRAINT company_members_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT company_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT company_members_pkey PRIMARY KEY (id),
    CONSTRAINT company_members_user_id_company_id_key UNIQUE (user_id, company_id)
);

ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.company_members
CREATE POLICY "Members can view colleagues" ON public.company_members
    FOR SELECT
    TO authenticated
    USING ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

CREATE POLICY "Users can join company with valid invite" ON public.company_members
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "Users can view their own memberships" ON public.company_members
    FOR SELECT
    TO authenticated
    USING ((auth.uid() = user_id));
