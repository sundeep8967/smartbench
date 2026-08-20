-- ==============================================================================
-- Table: public.worker_roles
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.worker_roles (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_id                      uuid                 NOT NULL,
    trade_id                       uuid                 NOT NULL,
    role_id                        uuid                 NOT NULL,
    role_type                      VARCHAR              NOT NULL,
    years_of_experience            integer              DEFAULT 0,
    average_rating                 numeric,
    review_count                   integer              DEFAULT 0,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT worker_roles_role_type_check CHECK (((role_type)::text = ANY (ARRAY['primary'::text, 'secondary'::text]))),
    CONSTRAINT worker_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT worker_roles_trade_id_fkey FOREIGN KEY (trade_id) REFERENCES trades(id),
    CONSTRAINT worker_roles_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT worker_roles_pkey PRIMARY KEY (id)
);

ALTER TABLE public.worker_roles ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.worker_roles
CREATE POLICY "worker_roles_read" ON public.worker_roles
    FOR SELECT
    TO authenticated
    USING (true);
