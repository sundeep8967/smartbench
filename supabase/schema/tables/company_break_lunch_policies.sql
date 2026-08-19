-- ==============================================================================
-- Table: public.company_break_lunch_policies
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.company_break_lunch_policies (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    jurisdiction_id                uuid                 NOT NULL,
    break_required_after_hours     numeric              NOT NULL,
    break_duration_minutes         integer              NOT NULL,
    break_is_paid                  boolean              DEFAULT false,
    lunch_required_after_hours     numeric              NOT NULL,
    lunch_duration_minutes         integer              NOT NULL,
    lunch_is_paid                  boolean              DEFAULT false,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT company_break_lunch_policies_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT company_break_lunch_policies_jurisdiction_id_fkey FOREIGN KEY (jurisdiction_id) REFERENCES jurisdictions(id),
    CONSTRAINT company_break_lunch_policies_pkey PRIMARY KEY (id),
    CONSTRAINT unique_company_jurisdiction_policy UNIQUE (company_id, jurisdiction_id)
);

ALTER TABLE public.company_break_lunch_policies ENABLE ROW LEVEL SECURITY;
