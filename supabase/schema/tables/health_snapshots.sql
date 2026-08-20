-- ==============================================================================
-- Table: public.health_snapshots
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.health_snapshots (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    service                        text                 NOT NULL,
    status                         text                 NOT NULL,
    latency_ms                     integer              DEFAULT 0,
    details                        jsonb,
    created_at                     timestamp with time zone DEFAULT now(),
    CONSTRAINT health_snapshots_pkey PRIMARY KEY (id)
);

ALTER TABLE public.health_snapshots ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.health_snapshots
CREATE POLICY "Service roles insert snapshots" ON public.health_snapshots
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK (true);

CREATE POLICY "SuperAdmins view snapshots" ON public.health_snapshots
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (true);
