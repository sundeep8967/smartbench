-- ==============================================================================
-- Table: public.worker_rates
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.worker_rates (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_id                      uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    hourly_rate                    numeric              NOT NULL,
    overtime_rate                  numeric,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    base_pay_rate                  numeric,
    labor_burden_rate              numeric,
    markup_rate                    numeric,
    CONSTRAINT worker_rates_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT worker_rates_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT worker_rates_pkey PRIMARY KEY (id),
    CONSTRAINT worker_rates_worker_id_company_id_key UNIQUE (worker_id, company_id)
);

ALTER TABLE public.worker_rates ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.worker_rates
CREATE POLICY "Admins and Managers can manage worker rates" ON public.worker_rates
    FOR ALL
    TO authenticated
    USING (has_role(ARRAY['Admin'::text, 'Manager'::text], company_id))
    WITH CHECK (has_role(ARRAY['Admin'::text, 'Manager'::text], company_id));

CREATE POLICY "Anyone can view listed worker rates" ON public.worker_rates
    FOR SELECT
    TO authenticated
    USING ((EXISTS ( SELECT 1
   FROM worker_availability wa
  WHERE ((wa.worker_id = worker_rates.worker_id) AND (wa.is_active = true)))));

CREATE POLICY "Lenders view own worker rates" ON public.worker_rates
    FOR SELECT
    TO authenticated
    USING (has_role(ARRAY['Admin'::text, 'Manager'::text, 'Supervisor'::text, 'Worker'::text], company_id));
