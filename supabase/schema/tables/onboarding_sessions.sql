-- ==============================================================================
-- Table: public.onboarding_sessions
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.onboarding_sessions (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid,
    company_id                     uuid,
    current_step                   integer              DEFAULT 1                      NOT NULL,
    step_data                      jsonb                DEFAULT '{}'::jsonb            NOT NULL,
    completed                      boolean              DEFAULT false,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    expires_at                     TIMESTAMP,
    CONSTRAINT onboarding_sessions_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT onboarding_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT onboarding_sessions_pkey PRIMARY KEY (id)
);

ALTER TABLE public.onboarding_sessions ENABLE ROW LEVEL SECURITY;
