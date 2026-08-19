-- ==============================================================================
-- Table: public.jurisdictions
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.jurisdictions (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT jurisdictions_pkey PRIMARY KEY (id)
);

ALTER TABLE public.jurisdictions ENABLE ROW LEVEL SECURITY;
