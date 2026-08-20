-- ==============================================================================
-- Table: public.zip_codes
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.zip_codes (
    zip_code                       VARCHAR              NOT NULL,
    latitude                       numeric              NOT NULL,
    longitude                      numeric              NOT NULL,
    city                           VARCHAR,
    state                          VARCHAR,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT zip_codes_pkey PRIMARY KEY (zip_code)
);

ALTER TABLE public.zip_codes ENABLE ROW LEVEL SECURITY;
