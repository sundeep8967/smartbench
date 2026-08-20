-- ==============================================================================
-- Table: public.direct_messages
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.direct_messages (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    sender_user_id                 uuid                 NOT NULL,
    sender_company_id              uuid                 NOT NULL,
    recipient_company_id           uuid                 NOT NULL,
    worker_id                      uuid,
    message                        text                 NOT NULL,
    is_read                        boolean              DEFAULT false,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT direct_messages_recipient_company_id_fkey FOREIGN KEY (recipient_company_id) REFERENCES companies(id),
    CONSTRAINT direct_messages_sender_company_id_fkey FOREIGN KEY (sender_company_id) REFERENCES companies(id),
    CONSTRAINT direct_messages_sender_user_id_fkey FOREIGN KEY (sender_user_id) REFERENCES users(id),
    CONSTRAINT direct_messages_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT direct_messages_pkey PRIMARY KEY (id)
);

ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.direct_messages
CREATE POLICY "dm_insert" ON public.direct_messages
    FOR INSERT
    TO authenticated
    WITH CHECK ((sender_user_id = auth.uid()));

CREATE POLICY "dm_read" ON public.direct_messages
    FOR SELECT
    TO authenticated
    USING (((sender_user_id = auth.uid()) OR (recipient_company_id IN ( SELECT company_members.company_id
   FROM company_members
  WHERE (company_members.user_id = auth.uid())))));
