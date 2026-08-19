-- ==============================================================================
-- Table: public.dispute_messages
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.dispute_messages (
    id                             uuid                 DEFAULT uuid_generate_v4()     NOT NULL,
    time_entry_id                  uuid                 NOT NULL,
    sender_id                      uuid                 NOT NULL,
    sender_company_id              uuid                 NOT NULL,
    message                        text                 NOT NULL,
    is_system_message              boolean              DEFAULT false,
    evidence_url                   text,
    created_at                     timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT dispute_messages_sender_company_id_fkey FOREIGN KEY (sender_company_id) REFERENCES companies(id),
    CONSTRAINT dispute_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES auth.users(id),
    CONSTRAINT dispute_messages_time_entry_id_fkey FOREIGN KEY (time_entry_id) REFERENCES time_entries(id),
    CONSTRAINT dispute_messages_pkey PRIMARY KEY (id)
);

ALTER TABLE public.dispute_messages ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.dispute_messages
CREATE POLICY "Users can insert dispute messages for their company's time entr" ON public.dispute_messages
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK (((sender_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM ((company_members cm
     JOIN time_entries te ON ((te.id = dispute_messages.time_entry_id)))
     JOIN bookings b ON ((b.id = te.booking_id)))
  WHERE ((cm.user_id = auth.uid()) AND (cm.company_id = dispute_messages.sender_company_id) AND ((cm.status)::text = 'Active'::text) AND ((cm.company_id = b.borrower_company_id) OR (cm.company_id = b.lender_company_id)))))));

CREATE POLICY "Users can view dispute messages for their company's time entrie" ON public.dispute_messages
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM ((company_members cm
     JOIN time_entries te ON ((te.id = dispute_messages.time_entry_id)))
     JOIN bookings b ON ((b.id = te.booking_id)))
  WHERE ((cm.user_id = auth.uid()) AND ((cm.status)::text = 'Active'::text) AND ((cm.company_id = b.borrower_company_id) OR (cm.company_id = b.lender_company_id))))));
