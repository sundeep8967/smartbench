-- ==============================================================================
-- Table: public.favorites
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.favorites (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    worker_id                      uuid                 NOT NULL,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT favorites_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT favorites_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT favorites_pkey PRIMARY KEY (id),
    CONSTRAINT favorites_user_id_worker_id_key UNIQUE (user_id, worker_id)
);

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.favorites
CREATE POLICY "favorites_delete" ON public.favorites
    FOR DELETE
    TO authenticated
    USING ((user_id = auth.uid()));

CREATE POLICY "favorites_insert" ON public.favorites
    FOR INSERT
    TO authenticated
    WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "favorites_read" ON public.favorites
    FOR SELECT
    TO authenticated
    USING ((user_id = auth.uid()));
