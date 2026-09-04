-- ==============================================================================
-- Table: public.worker_profiles
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.worker_profiles (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    trade                          VARCHAR,
    skills                         jsonb,
    years_of_experience            jsonb,
    languages                      jsonb,
    tools_equipment                text,
    photo_url                      text,
    home_zip_code                  text,
    max_travel_distance_miles      integer              DEFAULT 50,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    travel_radius_miles            integer              DEFAULT 50,
    earliest_start_time            TIME,
    latest_end_time                TIME,
    lat                            DOUBLE PRECISION,
    lng                            DOUBLE PRECISION,
    home_city                      VARCHAR,
    home_state                     VARCHAR,
    home_timezone                  VARCHAR,
    same_day_opt_in                boolean              DEFAULT false,
    same_day_notice_hours          numeric              DEFAULT 1.5,
    long_term_eligible             boolean              DEFAULT false,
    shifts_worked                  integer              DEFAULT 0,
    on_time_rating                 numeric,
    overall_rating                 numeric,
    CONSTRAINT worker_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT worker_profiles_pkey PRIMARY KEY (id),
    CONSTRAINT worker_profiles_user_id_key UNIQUE (user_id)
);

ALTER TABLE public.worker_profiles ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.worker_profiles
CREATE POLICY "Public profiles are viewable by everyone" ON public.worker_profiles
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (true);

CREATE POLICY "Users can insert own profile" ON public.worker_profiles
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can update own profile" ON public.worker_profiles
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((auth.uid() = user_id));
