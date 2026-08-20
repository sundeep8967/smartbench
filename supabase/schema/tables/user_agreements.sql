-- ==============================================================================
-- Table: public.user_agreements
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.user_agreements (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    agreement_type                 VARCHAR              NOT NULL,
    timestamp                      TIMESTAMP            DEFAULT now()                  NOT NULL,
    ip_address                     VARCHAR,
    user_agent                     text,
    CONSTRAINT user_agreements_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT user_agreements_pkey PRIMARY KEY (id)
);

ALTER TABLE public.user_agreements ENABLE ROW LEVEL SECURITY;
