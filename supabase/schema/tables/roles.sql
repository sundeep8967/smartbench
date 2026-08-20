-- ==============================================================================
-- Table: public.roles
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.roles (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    trade_id                       uuid                 NOT NULL,
    name                           VARCHAR              NOT NULL,
    display_order                  integer              DEFAULT 0,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT roles_trade_id_fkey FOREIGN KEY (trade_id) REFERENCES trades(id),
    CONSTRAINT roles_pkey PRIMARY KEY (id),
    CONSTRAINT roles_trade_id_name_key UNIQUE (trade_id, name)
);

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.roles
CREATE POLICY "roles_read" ON public.roles
    FOR SELECT
    TO authenticated
    USING (true);
