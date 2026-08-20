-- ==============================================================================
-- Table: public.worker_availability
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.worker_availability (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_id                      uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    availability_mode              VARCHAR              NOT NULL,
    start_date                     date,
    end_date                       date,
    blocked_dates                  ARRAY,
    recall_notice_days             integer              DEFAULT 3,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    minimum_shift_length_hours     integer,
    CONSTRAINT worker_availability_dates_check CHECK (((end_date >= start_date) OR (end_date IS NULL))),
    CONSTRAINT worker_availability_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT worker_availability_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT worker_availability_pkey PRIMARY KEY (id),
    CONSTRAINT worker_availability_worker_company_key UNIQUE (worker_id, company_id)
);

ALTER TABLE public.worker_availability ENABLE ROW LEVEL SECURITY;
