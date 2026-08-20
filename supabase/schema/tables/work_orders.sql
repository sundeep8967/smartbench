-- ==============================================================================
-- Table: public.work_orders
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.work_orders (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    project_id                     uuid                 NOT NULL,
    role                           VARCHAR              NOT NULL,
    quantity                       integer              DEFAULT 1                      NOT NULL,
    start_date                     date                 NOT NULL,
    end_date                       date                 NOT NULL,
    start_time                     TIME                 NOT NULL,
    end_time                       TIME                 NOT NULL,
    status                         VARCHAR              DEFAULT 'Draft'::character varying NOT NULL,
    description                    text,
    hourly_rate_min                numeric,
    hourly_rate_max                numeric,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT work_orders_dates_check CHECK ((end_date >= start_date)),
    CONSTRAINT work_orders_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT work_orders_pkey PRIMARY KEY (id)
);

ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.work_orders
CREATE POLICY "Company admins/managers can manage work orders" ON public.work_orders
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM (projects
     JOIN company_members ON ((company_members.company_id = projects.company_id)))
  WHERE ((projects.id = work_orders.project_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text, 'superadmin'::text])))));

CREATE POLICY "Company members can view their project work orders" ON public.work_orders
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM (projects
     JOIN company_members ON ((company_members.company_id = projects.company_id)))
  WHERE ((projects.id = work_orders.project_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text)))));
