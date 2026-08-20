-- ==============================================================================
-- Table: public.worker_role_specialties
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.worker_role_specialties (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_role_id                 uuid                 NOT NULL,
    specialty_id                   uuid                 NOT NULL,
    CONSTRAINT worker_role_specialties_specialty_id_fkey FOREIGN KEY (specialty_id) REFERENCES specialties(id),
    CONSTRAINT worker_role_specialties_worker_role_id_fkey FOREIGN KEY (worker_role_id) REFERENCES worker_roles(id),
    CONSTRAINT worker_role_specialties_pkey PRIMARY KEY (id),
    CONSTRAINT worker_role_specialties_worker_role_id_specialty_id_key UNIQUE (worker_role_id, specialty_id)
);

ALTER TABLE public.worker_role_specialties ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.worker_role_specialties
CREATE POLICY "worker_role_specialties_read" ON public.worker_role_specialties
    FOR SELECT
    TO authenticated
    USING (true);
