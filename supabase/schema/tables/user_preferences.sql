-- ==============================================================================
-- Table: public.user_preferences
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.user_preferences (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    timezone                       VARCHAR,
    quiet_hours_start              TIME,
    quiet_hours_end                TIME,
    sms_enabled                    boolean              DEFAULT true,
    email_enabled                  boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    notification_settings          jsonb                DEFAULT '{}'::jsonb,
    CONSTRAINT user_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT user_preferences_pkey PRIMARY KEY (id),
    CONSTRAINT user_preferences_user_id_key UNIQUE (user_id)
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
