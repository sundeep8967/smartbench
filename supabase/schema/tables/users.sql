-- ==============================================================================
-- Table: public.users
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.users (
    id                             uuid                 NOT NULL,
    email                          text                 NOT NULL,
    full_name                      text,
    created_at                     timestamp with time zone DEFAULT now(),
    firebase_uid                   text,
    mobile_number                  VARCHAR,
    password_hash                  VARCHAR,
    user_state                     VARCHAR              DEFAULT 'Invited'::character varying NOT NULL,
    stripe_identity_id             VARCHAR,
    updated_at                     TIMESTAMP            DEFAULT now(),
    avatar_url                     text,
    is_onboarded                   boolean              DEFAULT false,
    is_banned                      boolean              DEFAULT false,
    banned_reason                  text,
    banned_at                      timestamp with time zone,
    strikes                        integer              DEFAULT 0,
    is_shadow_banned               boolean              DEFAULT false,
    is_active                      boolean              DEFAULT true,
    is_deleted                     boolean              DEFAULT false,
    CONSTRAINT users_contact_check CHECK (((email IS NOT NULL) OR (mobile_number IS NOT NULL))),
    CONSTRAINT users_pkey PRIMARY KEY (id),
    CONSTRAINT users_firebase_uid_key UNIQUE (firebase_uid),
    CONSTRAINT users_mobile_number_key UNIQUE (mobile_number)
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.users
CREATE POLICY "Anyone can view listed workers" ON public.users
    FOR SELECT
    TO authenticated
    USING (((user_state)::text = 'Listed'::text));

CREATE POLICY "Users can insert own profile" ON public.users
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((id = auth.uid()));

CREATE POLICY "Users can update own profile" ON public.users
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((id = auth.uid()));

CREATE POLICY "Users can view fellow company members" ON public.users
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (((id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM (company_members cm1
     JOIN company_members cm2 ON ((cm1.company_id = cm2.company_id)))
  WHERE ((cm1.user_id = auth.uid()) AND (cm2.user_id = users.id) AND ((cm1.status)::text = 'Active'::text) AND ((cm2.status)::text = 'Active'::text))))));
