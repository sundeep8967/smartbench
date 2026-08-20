-- ==============================================================================
-- Table: public.insurance_policies
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.insurance_policies (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    insurance_type                 VARCHAR              NOT NULL,
    expiration_date                date                 NOT NULL,
    document_url                   text,
    uploaded_at                    TIMESTAMP            DEFAULT now(),
    is_active                      boolean              DEFAULT true,
    is_self_certified_by_lender    boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT insurance_policies_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT insurance_policies_pkey PRIMARY KEY (id)
);

ALTER TABLE public.insurance_policies ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.insurance_policies
CREATE POLICY "Admins and Managers can manage insurance policies" ON public.insurance_policies
    FOR ALL
    TO authenticated
    USING (has_role(ARRAY['Admin'::text, 'Manager'::text], company_id))
    WITH CHECK (has_role(ARRAY['Admin'::text, 'Manager'::text], company_id));

CREATE POLICY "Company members can view insurance policies" ON public.insurance_policies
    FOR SELECT
    TO authenticated
    USING ((EXISTS ( SELECT 1
   FROM company_members cm
  WHERE ((cm.user_id = auth.uid()) AND (cm.company_id = insurance_policies.company_id) AND ((cm.status)::text = 'Active'::text)))));
