-- ==============================================================================
-- Table: public.company_invitations
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.company_invitations (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    email                          VARCHAR              NOT NULL,
    role                           VARCHAR              DEFAULT 'Worker'::character varying NOT NULL,
    status                         VARCHAR              DEFAULT 'pending'::character varying NOT NULL,
    invited_by                     uuid,
    expires_at                     TIMESTAMP            DEFAULT (now() + '7 days'::interval),
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT company_invitations_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT company_invitations_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES users(id),
    CONSTRAINT company_invitations_pkey PRIMARY KEY (id),
    CONSTRAINT company_invitations_company_id_email_key UNIQUE (company_id, email)
);

ALTER TABLE public.company_invitations ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.company_invitations
CREATE POLICY "Admins/Managers can create invites" ON public.company_invitations
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = company_invitations.company_id) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text])))));

CREATE POLICY "Admins/Managers can update their company invitations" ON public.company_invitations
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = company_invitations.company_id) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text])))))
    WITH CHECK ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = company_invitations.company_id) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text])))));

CREATE POLICY "Admins/Managers can view their company invitations" ON public.company_invitations
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = company_invitations.company_id) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text])))));

CREATE POLICY "Users can update their own invitations" ON public.company_invitations
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING (((email)::text = (auth.jwt() ->> 'email'::text)));

CREATE POLICY "Users can view invitations for their email" ON public.company_invitations
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (((email)::text = (auth.jwt() ->> 'email'::text)));
