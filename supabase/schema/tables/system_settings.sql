-- ==============================================================================
-- Table: public.system_settings
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.system_settings (
    key                            VARCHAR              NOT NULL,
    value                          jsonb                NOT NULL,
    updated_at                     timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_by                     uuid,
    CONSTRAINT system_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES users(id),
    CONSTRAINT system_settings_pkey PRIMARY KEY (key)
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.system_settings
CREATE POLICY "SuperAdmins can insert system settings" ON public.system_settings
    FOR INSERT
    TO authenticated
    WITH CHECK (has_role(ARRAY['SuperAdmin'::text]));

CREATE POLICY "SuperAdmins can update system settings" ON public.system_settings
    FOR UPDATE
    TO authenticated
    USING (has_role(ARRAY['SuperAdmin'::text]));

CREATE POLICY "SuperAdmins can view system settings" ON public.system_settings
    FOR SELECT
    TO authenticated
    USING (has_role(ARRAY['SuperAdmin'::text]));
