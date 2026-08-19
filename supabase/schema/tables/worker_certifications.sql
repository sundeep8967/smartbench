-- ==============================================================================
-- Table: public.worker_certifications
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.worker_certifications (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_id                      uuid                 NOT NULL,
    system_certification_id        uuid,
    custom_name                    VARCHAR,
    expiration_date                date,
    document_url                   text,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    credential_type                credential_type      DEFAULT 'training_cert'::credential_type NOT NULL,
    cert_number                    VARCHAR(100),
    issuing_org                    VARCHAR(200),
    issue_date                     date,
    verified                       boolean              DEFAULT false,
    years_experience               integer,
    appointing_employer            VARCHAR(200),
    CONSTRAINT worker_certifications_name_check CHECK (((system_certification_id IS NOT NULL) OR (custom_name IS NOT NULL))),
    CONSTRAINT worker_certifications_system_certification_id_fkey FOREIGN KEY (system_certification_id) REFERENCES system_certifications(id),
    CONSTRAINT worker_certifications_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT worker_certifications_pkey PRIMARY KEY (id)
);

ALTER TABLE public.worker_certifications ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.worker_certifications
CREATE POLICY "worker_certifications_read" ON public.worker_certifications
    FOR SELECT
    TO authenticated
    USING (true);
