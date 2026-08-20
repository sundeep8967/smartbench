-- ==============================================================================
-- Table: public.health_alert_settings
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.health_alert_settings (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    email                          text                 NOT NULL,
    notify_on_error                boolean              DEFAULT true,
    notify_on_degraded             boolean              DEFAULT true,
    updated_at                     timestamp with time zone DEFAULT now(),
    CONSTRAINT health_alert_settings_pkey PRIMARY KEY (id)
);

ALTER TABLE public.health_alert_settings ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.health_alert_settings
CREATE POLICY "SuperAdmins manage alert settings" ON public.health_alert_settings
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING (true);

CREATE POLICY "SuperAdmins view alert settings" ON public.health_alert_settings
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (true);
