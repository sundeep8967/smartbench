-- ==============================================================================
-- Table: public.saved_searches
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.saved_searches (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    borrower_company_id            uuid                 NOT NULL,
    name                           VARCHAR              NOT NULL,
    search_criteria                jsonb                NOT NULL,
    alert_preference               VARCHAR              DEFAULT 'Daily_Digest'::character varying NOT NULL,
    timezone                       VARCHAR              DEFAULT 'America/Chicago'::character varying NOT NULL,
    is_active                      boolean              DEFAULT true,
    last_checked_at                TIMESTAMP,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT saved_searches_borrower_company_id_fkey FOREIGN KEY (borrower_company_id) REFERENCES companies(id),
    CONSTRAINT saved_searches_pkey PRIMARY KEY (id)
);

ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.saved_searches
CREATE POLICY "Users can manage their company's saved searches" ON public.saved_searches
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = saved_searches.borrower_company_id)))));
