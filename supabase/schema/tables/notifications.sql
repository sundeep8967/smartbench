-- ==============================================================================
-- Table: public.notifications
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.notifications (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    type                           text                 NOT NULL,
    title                          text                 NOT NULL,
    message                        text                 NOT NULL,
    read                           boolean              DEFAULT false,
    action_url                     text,
    created_at                     timestamp with time zone DEFAULT now(),
    CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id),
    CONSTRAINT notifications_pkey PRIMARY KEY (id)
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.notifications
CREATE POLICY "Users can insert their own notifications" ON public.notifications
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can update their own notifications" ON public.notifications
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((auth.uid() = user_id));

CREATE POLICY "Users can view their own notifications" ON public.notifications
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((auth.uid() = user_id));
