-- ==============================================================================
-- Table: public.cart_items
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.cart_items (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    borrower_company_id            uuid                 NOT NULL,
    work_order_id                  uuid,
    worker_id                      uuid                 NOT NULL,
    hourly_rate                    numeric              NOT NULL,
    start_date                     date                 NOT NULL,
    end_date                       date                 NOT NULL,
    created_at                     TIMESTAMP            DEFAULT now(),
    project_id                     uuid,
    shift_start_time               TIME,
    shift_end_time                 TIME,
    CONSTRAINT cart_items_borrower_company_id_fkey FOREIGN KEY (borrower_company_id) REFERENCES companies(id),
    CONSTRAINT cart_items_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT cart_items_work_order_id_fkey FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
    CONSTRAINT cart_items_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT fk_cart_worker_profile FOREIGN KEY (worker_id) REFERENCES worker_profiles(user_id),
    CONSTRAINT cart_items_pkey PRIMARY KEY (id),
    CONSTRAINT cart_items_work_order_id_worker_id_key UNIQUE (work_order_id, worker_id)
);

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.cart_items
CREATE POLICY "Company members can view/manage their cart" ON public.cart_items
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.company_id = cart_items.borrower_company_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text)))));
