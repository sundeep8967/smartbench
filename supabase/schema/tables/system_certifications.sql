-- ==============================================================================
-- Table: public.system_certifications
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.system_certifications (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    trade_id                       uuid,
    role_id                        uuid,
    display_order                  integer              DEFAULT 0,
    credential_type                credential_type      DEFAULT 'training_cert'::credential_type NOT NULL,
    CONSTRAINT system_certifications_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    CONSTRAINT system_certifications_trade_id_fkey FOREIGN KEY (trade_id) REFERENCES trades(id) ON DELETE CASCADE,
    CONSTRAINT system_certifications_pkey PRIMARY KEY (id),
    CONSTRAINT system_certifications_name_key UNIQUE (name)
);

ALTER TABLE public.system_certifications ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.system_certifications
CREATE POLICY "system_certifications_read" ON public.system_certifications
    FOR SELECT
    TO authenticated
    USING (true);
