-- ==============================================================================
-- Table: public.trades
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.trades (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL,
    display_order                  integer              DEFAULT 0,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    is_favorite                    boolean              DEFAULT false,
    CONSTRAINT trades_pkey PRIMARY KEY (id),
    CONSTRAINT trades_name_key UNIQUE (name)
);

ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.trades
CREATE POLICY "trades_read" ON public.trades
    FOR SELECT
    TO authenticated
    USING (true);
