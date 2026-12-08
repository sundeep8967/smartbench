-- Phase 1: Project geofence radius, normalized timesheet_events, timesheet_versions, and supervisor project check-in evidence

-- 1. Project geofence radius (default 500 feet)
ALTER TABLE public.projects
    ADD COLUMN IF NOT EXISTS geofence_radius_feet integer NOT NULL DEFAULT 500;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'projects_geofence_radius_feet_check'
    ) THEN
        ALTER TABLE public.projects
            ADD CONSTRAINT projects_geofence_radius_feet_check
            CHECK (geofence_radius_feet >= 100 AND geofence_radius_feet <= 5280);
    END IF;
END $$;

-- 2. Supervisor check-in project scoping & GPS/photo evidence
ALTER TABLE public.user_agreements
    ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id),
    ADD COLUMN IF NOT EXISTS gps_coords jsonb,
    ADD COLUMN IF NOT EXISTS gps_accuracy_m numeric,
    ADD COLUMN IF NOT EXISTS gps_status text,
    ADD COLUMN IF NOT EXISTS photo_url text,
    ADD COLUMN IF NOT EXISTS exception_reason text;

-- 3. Normalized timesheet_events (idempotent offline + supervisor + worker event log)
CREATE TABLE IF NOT EXISTS public.timesheet_events (
    id                  uuid                     DEFAULT gen_random_uuid() NOT NULL,
    client_event_id     uuid                     NOT NULL,
    time_entry_id       uuid                     REFERENCES public.time_entries(id) ON DELETE CASCADE,
    booking_id          uuid                     REFERENCES public.bookings(id) ON DELETE CASCADE,
    worker_id           uuid                     NOT NULL REFERENCES public.users(id),
    project_id          uuid                     REFERENCES public.projects(id),
    actor_user_id       uuid                     NOT NULL REFERENCES public.users(id),
    actor_role          text                     NOT NULL,
    device_source       text                     NOT NULL DEFAULT 'worker_pwa',
    event_type          text                     NOT NULL,
    tap_time            timestamp with time zone NOT NULL,
    edited_time         timestamp with time zone,
    server_received_at  timestamp with time zone DEFAULT now() NOT NULL,
    gps_coords          jsonb,
    gps_accuracy_m      numeric,
    gps_status          text,
    photo_url           text,
    exception_type      text,
    exception_reason    text,
    superseded_by       uuid,
    conflict_status     text                     NOT NULL DEFAULT 'none',
    created_at          timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT timesheet_events_pkey PRIMARY KEY (id),
    CONSTRAINT timesheet_events_client_event_id_key UNIQUE (client_event_id),
    CONSTRAINT timesheet_events_actor_role_check CHECK (actor_role IN ('worker', 'supervisor', 'admin', 'manager', 'superadmin', 'system')),
    CONSTRAINT timesheet_events_event_type_check CHECK (event_type IN ('clock_in', 'break_start', 'break_end', 'clock_out')),
    CONSTRAINT timesheet_events_conflict_status_check CHECK (conflict_status IN ('none', 'pending_review', 'resolved_accepted', 'resolved_worker_submitted', 'disputed'))
);

ALTER TABLE public.timesheet_events ENABLE ROW LEVEL SECURITY;

-- 4. Versioned timesheet review snapshots & timers
CREATE TABLE IF NOT EXISTS public.timesheet_versions (
    id                      uuid                     DEFAULT gen_random_uuid() NOT NULL,
    time_entry_id           uuid                     NOT NULL REFERENCES public.time_entries(id) ON DELETE CASCADE,
    version_number          integer                  NOT NULL DEFAULT 1,
    submitted_by_user_id    uuid                     REFERENCES public.users(id),
    submitted_by_role       text                     NOT NULL,
    reviewer_role           text                     NOT NULL,
    deadline_at             timestamp with time zone,
    deadline_paused         boolean                  NOT NULL DEFAULT false,
    status                  text                     NOT NULL DEFAULT 'pending_review',
    events_snapshot         jsonb                    NOT NULL DEFAULT '[]'::jsonb,
    created_at              timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT timesheet_versions_pkey PRIMARY KEY (id),
    CONSTRAINT timesheet_versions_time_entry_version_key UNIQUE (time_entry_id, version_number),
    CONSTRAINT timesheet_versions_status_check CHECK (status IN ('pending_review', 'superseded', 'approved', 'auto_approved', 'disputed'))
);

ALTER TABLE public.timesheet_versions ENABLE ROW LEVEL SECURITY;

-- 5. Link time_entries to active version & missing-timesheet prompt state
ALTER TABLE public.time_entries
    ADD COLUMN IF NOT EXISTS current_version_id uuid REFERENCES public.timesheet_versions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS missing_prompted_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS still_working_until timestamp with time zone,
    ADD COLUMN IF NOT EXISTS unverifiable_at timestamp with time zone;
