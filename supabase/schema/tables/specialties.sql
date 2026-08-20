-- ==============================================================================
-- Table: public.specialties
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.specialties (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    trade_id                       uuid                 NOT NULL,
    role_id                        uuid                 NOT NULL,
    name                           VARCHAR              NOT NULL,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    display_order                  integer              DEFAULT 0,
    CONSTRAINT specialties_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT specialties_trade_id_fkey FOREIGN KEY (trade_id) REFERENCES trades(id),
    CONSTRAINT specialties_pkey PRIMARY KEY (id),
    CONSTRAINT specialties_trade_id_role_id_name_key UNIQUE (trade_id, role_id, name)
);

ALTER TABLE public.specialties ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.specialties
CREATE POLICY "specialties_read" ON public.specialties
    FOR SELECT
    TO authenticated
    USING (true);
