-- ==============================================================================
-- SmartBench Database Schema (Master Declarative Source of Truth)
-- Environments: Production (wsfvkzwkoeernbftbqat) & Dev (fgiiiaaladescndihyqn)
-- Total Tables: 37 | Total Columns: 416 | RLS Policies: 68 | RPC Functions: 9
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. CUSTOM ENUMS
DO 65032 BEGIN
    CREATE TYPE credential_type AS ENUM ('license', 'trade_cert', 'training_cert', 'equipment', 'designation');
EXCEPTION WHEN duplicate_object THEN null; END 65032;

DO 65032 BEGIN
    CREATE TYPE incident_severity AS ENUM ('Warning', 'Critical');
EXCEPTION WHEN duplicate_object THEN null; END 65032;

DO 65032 BEGIN
    CREATE TYPE incident_type AS ENUM ('Injury', 'Property_Damage', 'Tardiness', 'Workmanship', 'Conduct');
EXCEPTION WHEN duplicate_object THEN null; END 65032;

-- 3. TABLES DEFINITIONS & CONSTRAINTS
-- -----------------------------------------------------------------------------
-- TABLE: public.bookings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    project_id                     uuid                 NOT NULL,
    worker_id                      uuid                 NOT NULL,
    borrower_company_id            uuid                 NOT NULL,
    lender_company_id              uuid                 NOT NULL,
    start_date                     date                 NOT NULL,
    end_date                       date                 NOT NULL,
    status                         VARCHAR              NOT NULL,
    funded_period_end              TIMESTAMP,
    payment_type                   VARCHAR              NOT NULL,
    currency_code                  VARCHAR              DEFAULT 'USD'::character varying NOT NULL,
    total_amount                   bigint               DEFAULT 0                      NOT NULL,
    service_fee_amount             bigint               DEFAULT 0                      NOT NULL,
    worker_payout_amount           bigint               DEFAULT 0                      NOT NULL,
    termination_notice_days        integer,
    cancelled_at                   TIMESTAMP,
    cancelled_by                   uuid,
    primary_site_contact_id        uuid,
    ot_terms_snapshot              jsonb,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    work_order_id                  uuid,
    stripe_payment_intent_id       text,
    booking_type                   VARCHAR              DEFAULT 'Short-Term'::character varying,
    shift_start_time               TIME,
    shift_end_time                 TIME,
    insurance_status               VARCHAR              DEFAULT 'Verified'::character varying NOT NULL,
    cancellation_reason            text,
    penalty_amount                 numeric              DEFAULT 0                      NOT NULL,
    acord_fallback_penalty_hours_snapshot integer,
    CONSTRAINT bookings_dates_check CHECK ((end_date >= start_date)),
    CONSTRAINT bookings_borrower_company_id_fkey FOREIGN KEY (borrower_company_id) REFERENCES companies(id),
    CONSTRAINT bookings_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES users(id),
    CONSTRAINT bookings_lender_company_id_fkey FOREIGN KEY (lender_company_id) REFERENCES companies(id),
    CONSTRAINT bookings_primary_site_contact_id_fkey FOREIGN KEY (primary_site_contact_id) REFERENCES users(id),
    CONSTRAINT bookings_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT bookings_work_order_id_fkey FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
    CONSTRAINT bookings_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT bookings_pkey PRIMARY KEY (id)
);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.cart_items
-- -----------------------------------------------------------------------------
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
    booking_type                   VARCHAR              DEFAULT 'Short-Term'::character varying,
    role_title                     text,
    specialty                      text,
    sector                         text,
    project_type                   text,
    selected_dates                 jsonb                DEFAULT '[]'::jsonb            NOT NULL,
    weather_dependent              boolean              DEFAULT false                  NOT NULL,
    weather_condition              text,
    CONSTRAINT cart_items_borrower_company_id_fkey FOREIGN KEY (borrower_company_id) REFERENCES companies(id),
    CONSTRAINT cart_items_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT cart_items_work_order_id_fkey FOREIGN KEY (work_order_id) REFERENCES work_orders(id),
    CONSTRAINT cart_items_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT fk_cart_worker_profile FOREIGN KEY (worker_id) REFERENCES worker_profiles(user_id),
    CONSTRAINT cart_items_pkey PRIMARY KEY (id),
    CONSTRAINT cart_items_work_order_id_worker_id_key UNIQUE (work_order_id, worker_id)
);

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.companies
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.companies (
    id                             uuid                 DEFAULT uuid_generate_v4()     NOT NULL,
    name                           text                 NOT NULL,
    ein                            text,
    address                        text,
    kyb_status                     text                 DEFAULT 'pending'::text,
    type                           text,
    member_count                   integer              DEFAULT 0,
    created_at                     timestamp with time zone DEFAULT now(),
    stripe_account_id              text,
    default_currency               VARCHAR              DEFAULT 'USD'::character varying NOT NULL,
    strikes_count                  integer              DEFAULT 0,
    min_billable_hours             integer              DEFAULT 4,
    break_policy_type              VARCHAR,
    break_duration_minutes         integer,
    break_required_after_hours     integer,
    lunch_policy_type              VARCHAR,
    lunch_duration_minutes         integer,
    lunch_required_after_hours     integer,
    ot_rate_type                   VARCHAR              DEFAULT 'No_OT'::character varying,
    ot_rule_daily                  boolean              DEFAULT false,
    ot_rule_weekly                 boolean              DEFAULT false,
    ot_rule_weekend                boolean              DEFAULT false,
    trial_policy                   VARCHAR              DEFAULT '4_Hours'::character varying,
    no_show_fee_hours              numeric              DEFAULT 4.0,
    tax_exempt_status              boolean              DEFAULT false,
    updated_at                     TIMESTAMP            DEFAULT now(),
    contact_phone                  VARCHAR,
    city                           text,
    state                          text,
    zip_code                       text,
    lat                            numeric,
    lng                            numeric,
    minimum_shift_length_hours     integer              DEFAULT 8,
    is_banned                      boolean              DEFAULT false,
    banned_reason                  text,
    banned_at                      timestamp with time zone,
    strikes                        integer              DEFAULT 0,
    stripe_customer_id             text,
    is_shadow_banned               boolean              DEFAULT false,
    subscription_status            text                 DEFAULT 'trial'::text,
    subscription_plan              text,
    stripe_subscription_id         text,
    subscription_current_period_end timestamp with time zone,
    trial_ends_at                  timestamp with time zone DEFAULT (now() + '14 days'::interval),
    subscription_expiry_notified_at timestamp with time zone,
    recall_notice_days             integer              DEFAULT 3,
    long_term_recall_notice_days   integer              DEFAULT 3,
    break_policy_details           text,
    same_day_opt_in                boolean              DEFAULT false                  NOT NULL,
    long_term_opt_in               boolean              DEFAULT false                  NOT NULL,
    business_hours_start           time without time zone DEFAULT '05:00:00'::time without time zone NOT NULL,
    business_hours_end             time without time zone DEFAULT '16:00:00'::time without time zone NOT NULL,
    quiet_hours_start              time without time zone DEFAULT '20:00:00'::time without time zone NOT NULL,
    quiet_hours_end                time without time zone DEFAULT '05:00:00'::time without time zone NOT NULL,
    timezone                       VARCHAR              DEFAULT 'America/Chicago'::character varying NOT NULL,
    company_rep_delegation_id      uuid,
    acord_fallback_penalty_hours   integer              DEFAULT 4                      NOT NULL,
    logo_url                       text,
    CONSTRAINT companies_company_rep_delegation_id_fkey FOREIGN KEY (company_rep_delegation_id) REFERENCES company_members(id) ON DELETE SET NULL,
    CONSTRAINT companies_acord_fallback_penalty_hours_check CHECK ((acord_fallback_penalty_hours >= 1 AND acord_fallback_penalty_hours <= 8)),
    CONSTRAINT companies_kyb_status_check CHECK ((kyb_status = ANY (ARRAY['pending'::text, 'verified'::text, 'failed'::text]))),
    CONSTRAINT companies_subscription_plan_check CHECK ((subscription_plan = ANY (ARRAY['monthly'::text, 'annual'::text, NULL::text]))),
    CONSTRAINT companies_subscription_status_check CHECK ((subscription_status = ANY (ARRAY['trial'::text, 'active'::text, 'past_due'::text, 'canceled'::text, 'none'::text]))),
    CONSTRAINT companies_type_check CHECK ((type = ANY (ARRAY['solopreneur'::text, 'company'::text]))),
    CONSTRAINT companies_pkey PRIMARY KEY (id),
    CONSTRAINT companies_stripe_account_id_key UNIQUE (stripe_account_id)
);

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.company_break_lunch_policies
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_break_lunch_policies (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    jurisdiction_id                uuid                 NOT NULL,
    break_required_after_hours     numeric              NOT NULL,
    break_duration_minutes         integer              NOT NULL,
    break_is_paid                  boolean              DEFAULT false,
    lunch_required_after_hours     numeric              NOT NULL,
    lunch_duration_minutes         integer              NOT NULL,
    lunch_is_paid                  boolean              DEFAULT false,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT company_break_lunch_policies_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT company_break_lunch_policies_jurisdiction_id_fkey FOREIGN KEY (jurisdiction_id) REFERENCES jurisdictions(id),
    CONSTRAINT company_break_lunch_policies_pkey PRIMARY KEY (id),
    CONSTRAINT unique_company_jurisdiction_policy UNIQUE (company_id, jurisdiction_id)
);

ALTER TABLE public.company_break_lunch_policies ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.company_invitations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_invitations (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    email                          VARCHAR              NOT NULL,
    role                           VARCHAR              DEFAULT 'Worker'::character varying NOT NULL,
    status                         VARCHAR              DEFAULT 'pending'::character varying NOT NULL,
    invited_by                     uuid,
    full_name                      TEXT,
    expires_at                     TIMESTAMP            DEFAULT (now() + '7 days'::interval),
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT company_invitations_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT company_invitations_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES users(id),
    CONSTRAINT company_invitations_pkey PRIMARY KEY (id),
    CONSTRAINT company_invitations_company_id_email_key UNIQUE (company_id, email)
);

ALTER TABLE public.company_invitations ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.company_members
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_members (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    roles                          jsonb                DEFAULT '[]'::jsonb            NOT NULL,
    status                         VARCHAR              DEFAULT 'Invited'::character varying NOT NULL,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT company_members_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT company_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT company_members_pkey PRIMARY KEY (id),
    CONSTRAINT company_members_user_id_company_id_key UNIQUE (user_id, company_id)
);

ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.direct_messages
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- TABLE: public.dispute_messages
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- TABLE: public.favorites
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.favorites (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    worker_id                      uuid                 NOT NULL,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT favorites_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT favorites_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT favorites_pkey PRIMARY KEY (id),
    CONSTRAINT favorites_user_id_worker_id_key UNIQUE (user_id, worker_id)
);

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.health_alert_settings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.health_alert_settings (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    email                          text                 NOT NULL,
    notify_on_error                boolean              DEFAULT true,
    notify_on_degraded             boolean              DEFAULT true,
    updated_at                     timestamp with time zone DEFAULT now(),
    CONSTRAINT health_alert_settings_pkey PRIMARY KEY (id)
);

ALTER TABLE public.health_alert_settings ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.health_snapshots
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.health_snapshots (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    service                        text                 NOT NULL,
    status                         text                 NOT NULL,
    latency_ms                     integer              DEFAULT 0,
    details                        jsonb,
    created_at                     timestamp with time zone DEFAULT now(),
    CONSTRAINT health_snapshots_pkey PRIMARY KEY (id)
);

ALTER TABLE public.health_snapshots ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.incident_reports
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.incident_reports (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    booking_id                     uuid                 NOT NULL,
    reported_by                    uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    severity                       incident_severity    NOT NULL,
    type                           incident_type        NOT NULL,
    notes                          text                 NOT NULL,
    photo_urls                     ARRAY                DEFAULT '{}'::text[],
    created_at                     timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at                     timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT incident_reports_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id),
    CONSTRAINT incident_reports_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT incident_reports_reported_by_fkey FOREIGN KEY (reported_by) REFERENCES users(id),
    CONSTRAINT incident_reports_pkey PRIMARY KEY (id)
);

ALTER TABLE public.incident_reports ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.insurance_policies
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.insurance_policies (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    insurance_type                 VARCHAR              NOT NULL,
    expiration_date                date                 NOT NULL,
    document_url                   text,
    uploaded_at                    TIMESTAMP            DEFAULT now(),
    is_active                      boolean              DEFAULT true,
    is_self_certified_by_lender    boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT insurance_policies_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT insurance_policies_pkey PRIMARY KEY (id)
);

ALTER TABLE public.insurance_policies ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.jurisdictions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.jurisdictions (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT jurisdictions_pkey PRIMARY KEY (id)
);

ALTER TABLE public.jurisdictions ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.notifications
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- TABLE: public.onboarding_sessions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.onboarding_sessions (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid,
    company_id                     uuid,
    current_step                   integer              DEFAULT 1                      NOT NULL,
    step_data                      jsonb                DEFAULT '{}'::jsonb            NOT NULL,
    completed                      boolean              DEFAULT false,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    expires_at                     TIMESTAMP,
    CONSTRAINT onboarding_sessions_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT onboarding_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT onboarding_sessions_pkey PRIMARY KEY (id)
);

ALTER TABLE public.onboarding_sessions ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.overtime_requests
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.overtime_requests (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    booking_id                     uuid                 NOT NULL,
    worker_id                      uuid                 NOT NULL,
    borrower_company_id            uuid                 NOT NULL,
    requested_by                   uuid                 NOT NULL,
    shift_date                     date                 DEFAULT CURRENT_DATE           NOT NULL,
    requested_hours                numeric              NOT NULL,
    hourly_rate                    numeric              NOT NULL,
    overtime_rate                  numeric              NOT NULL,
    total_amount_cents             bigint               NOT NULL,
    service_fee_amount_cents       bigint               NOT NULL,
    worker_payout_amount_cents     bigint               NOT NULL,
    status                         VARCHAR              DEFAULT 'Pending_Worker_Approval'::character varying NOT NULL,
    payment_status                 VARCHAR              DEFAULT 'Pending'::character varying NOT NULL,
    payment_method_type            VARCHAR              DEFAULT 'Card_Full_Charge'::character varying NOT NULL,
    stripe_payment_intent_id       text,
    notes                          text,
    approved_at                    timestamp with time zone,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    updated_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT overtime_requests_pkey PRIMARY KEY (id),
    CONSTRAINT overtime_requests_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT overtime_requests_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT overtime_requests_borrower_company_id_fkey FOREIGN KEY (borrower_company_id) REFERENCES companies(id),
    CONSTRAINT overtime_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES users(id),
    CONSTRAINT overtime_requests_status_check CHECK (status IN ('Pending_Worker_Approval', 'Approved', 'Rejected', 'Cancelled', 'Completed')),
    CONSTRAINT overtime_requests_payment_status_check CHECK (payment_status IN ('Pending', 'Authorized', 'Captured', 'Failed', 'Refunded')),
    CONSTRAINT overtime_requests_payment_method_type_check CHECK (payment_method_type IN ('Card_Full_Charge', 'Escrow_Authorization'))
);

ALTER TABLE public.overtime_requests ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.projects
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    address                        text                 NOT NULL,
    timezone                       VARCHAR              NOT NULL,
    jurisdiction_id                uuid,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    name                           VARCHAR              DEFAULT 'Untitled Project'::character varying NOT NULL,
    daily_start_time               TIME,
    meeting_location_type          VARCHAR              DEFAULT 'Front of House'::character varying,
    meeting_instructions           text,
    lat                            DOUBLE PRECISION,
    lng                            DOUBLE PRECISION,
    project_description            text,
    minimum_shift_length_hours     integer,
    city                           VARCHAR,
    state                          VARCHAR,
    zip                            VARCHAR,
    required_attire                VARCHAR              DEFAULT 'Street Clothes'::character varying,
    required_attire_details        text,
    CONSTRAINT projects_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT projects_jurisdiction_id_fkey FOREIGN KEY (jurisdiction_id) REFERENCES jurisdictions(id),
    CONSTRAINT projects_pkey PRIMARY KEY (id)
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.role_certifications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_certifications (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    role_id                        uuid                 NOT NULL,
    system_certification_id        uuid                 NOT NULL,
    tier                           VARCHAR              NOT NULL DEFAULT 'optional',
    created_at                     timestamp with time zone DEFAULT now(),
    CONSTRAINT role_certifications_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    CONSTRAINT role_certifications_system_certification_id_fkey FOREIGN KEY (system_certification_id) REFERENCES system_certifications(id) ON DELETE CASCADE,
    CONSTRAINT role_certifications_pkey PRIMARY KEY (id),
    CONSTRAINT role_certifications_role_id_system_certification_id_key UNIQUE (role_id, system_certification_id),
    CONSTRAINT role_certifications_tier_check CHECK (tier IN ('required', 'optional'))
);

ALTER TABLE public.role_certifications ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.roles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    trade_id                       uuid                 NOT NULL,
    name                           VARCHAR              NOT NULL,
    display_order                  integer              DEFAULT 0,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT roles_trade_id_fkey FOREIGN KEY (trade_id) REFERENCES trades(id),
    CONSTRAINT roles_pkey PRIMARY KEY (id),
    CONSTRAINT roles_trade_id_name_key UNIQUE (trade_id, name)
);

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.saved_searches
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_searches (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    borrower_company_id            uuid                 NOT NULL,
    name                           VARCHAR              NOT NULL,
    search_criteria                jsonb                NOT NULL,
    alert_preference               VARCHAR              DEFAULT 'Daily_Digest'::character varying NOT NULL,
    timezone                       VARCHAR              DEFAULT 'America/Chicago'::character varying NOT NULL,
    is_active                      boolean              DEFAULT true,
    last_checked_at                TIMESTAMP,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT saved_searches_borrower_company_id_fkey FOREIGN KEY (borrower_company_id) REFERENCES companies(id),
    CONSTRAINT saved_searches_pkey PRIMARY KEY (id)
);

ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.specialties
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.specialties (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    trade_id                       uuid                 NOT NULL,
    role_id                        uuid                 NOT NULL,
    name                           VARCHAR              NOT NULL,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    display_order                  integer              DEFAULT 0,
    CONSTRAINT specialties_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT specialties_trade_id_fkey FOREIGN KEY (trade_id) REFERENCES trades(id),
    CONSTRAINT specialties_pkey PRIMARY KEY (id),
    CONSTRAINT specialties_trade_id_role_id_name_key UNIQUE (trade_id, role_id, name)
);

ALTER TABLE public.specialties ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.system_certifications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_certifications (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    trade_id                       uuid,
    role_id                        uuid,
    display_order                  integer              DEFAULT 0,
    credential_type                credential_type      DEFAULT 'training_cert'::credential_type NOT NULL,
    CONSTRAINT system_certifications_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    CONSTRAINT system_certifications_trade_id_fkey FOREIGN KEY (trade_id) REFERENCES trades(id) ON DELETE CASCADE,
    CONSTRAINT system_certifications_pkey PRIMARY KEY (id),
    CONSTRAINT system_certifications_name_key UNIQUE (name)
);

ALTER TABLE public.system_certifications ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.system_logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_logs (
    id                             uuid                 DEFAULT uuid_generate_v4()     NOT NULL,
    level                          text                 NOT NULL,
    service                        text                 NOT NULL,
    message                        text                 NOT NULL,
    metadata                       jsonb,
    resolved                       boolean              DEFAULT false,
    created_at                     timestamp with time zone DEFAULT now()                  NOT NULL,
    CONSTRAINT system_logs_level_check CHECK ((level = ANY (ARRAY['info'::text, 'warning'::text, 'error'::text, 'critical'::text]))),
    CONSTRAINT system_logs_pkey PRIMARY KEY (id)
);

ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.system_settings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_settings (
    key                            VARCHAR              NOT NULL,
    value                          jsonb                NOT NULL,
    updated_at                     timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_by                     uuid,
    CONSTRAINT system_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES users(id),
    CONSTRAINT system_settings_pkey PRIMARY KEY (key)
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.time_entries
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.time_entries (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    booking_id                     uuid,
    project_id                     uuid,
    clock_in                       timestamp with time zone DEFAULT now()                  NOT NULL,
    clock_out                      timestamp with time zone,
    break_start                    timestamp with time zone,
    break_end                      timestamp with time zone,
    total_break_minutes            integer              DEFAULT 0,
    status                         VARCHAR              DEFAULT 'Active'::character varying NOT NULL,
    gps_clock_in                   jsonb,
    gps_clock_out                  jsonb,
    notes                          text,
    created_at                     timestamp with time zone DEFAULT now(),
    updated_at                     timestamp with time zone DEFAULT now(),
    auto_approval_at               timestamp with time zone,
    payout_released                boolean              DEFAULT false                  NOT NULL,
    payout_amount                  bigint,
    stripe_transfer_id             text,
    verified_at                    timestamp with time zone,
    verified_by                    uuid,
    project_photo_url              text,
    travel_duration_minutes        integer              DEFAULT 0                      NOT NULL,
    is_draft                       boolean              DEFAULT false                  NOT NULL,
    submitted_at                   timestamp with time zone,
    travel_start                   timestamp with time zone,
    system_clock_in                timestamp with time zone,
    system_clock_out               timestamp with time zone,
    edit_audit_log                 jsonb                DEFAULT '[]'::jsonb            NOT NULL,
    overtime_request_id            uuid,
    is_overtime                    boolean              DEFAULT false                  NOT NULL,
    CONSTRAINT time_entries_status_check CHECK (((status)::text = ANY (ARRAY['Active'::text, 'Submitted'::text, 'Pending'::text, 'Pending_Verification'::text, 'Verified'::text, 'Disputed'::text, 'Completed'::text, 'Reported_Sick'::text, 'No_Show'::text]))),
    CONSTRAINT time_entries_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id),
    CONSTRAINT time_entries_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT time_entries_overtime_request_id_fkey FOREIGN KEY (overtime_request_id) REFERENCES overtime_requests(id) ON DELETE SET NULL,
    CONSTRAINT time_entries_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT time_entries_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id),
    CONSTRAINT time_entries_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES auth.users(id),
    CONSTRAINT time_entries_pkey PRIMARY KEY (id)
);

ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.trades
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trades (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL,
    display_order                  integer              DEFAULT 0,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    is_favorite                    boolean              DEFAULT false,
    CONSTRAINT trades_pkey PRIMARY KEY (id),
    CONSTRAINT trades_name_key UNIQUE (name)
);

ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.user_agreements
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_agreements (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    user_id                        uuid                 NOT NULL,
    agreement_type                 VARCHAR              NOT NULL,
    timestamp                      TIMESTAMPTZ          DEFAULT now()                  NOT NULL,
    ip_address                     VARCHAR,
    user_agent                     text,
    document_hash                  text,
    signer_email                   text,
    CONSTRAINT user_agreements_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT user_agreements_pkey PRIMARY KEY (id)
);

ALTER TABLE public.user_agreements ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.user_preferences
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- TABLE: public.users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
    id                             uuid                 NOT NULL,
    email                          text                 NOT NULL,
    full_name                      text,
    created_at                     timestamp with time zone DEFAULT now(),
    firebase_uid                   text,
    mobile_number                  VARCHAR,
    password_hash                  VARCHAR,
    user_state                     VARCHAR              DEFAULT 'Invited'::character varying NOT NULL,
    stripe_identity_id             VARCHAR,
    updated_at                     TIMESTAMP            DEFAULT now(),
    avatar_url                     text,
    is_onboarded                   boolean              DEFAULT false,
    is_banned                      boolean              DEFAULT false,
    banned_reason                  text,
    banned_at                      timestamp with time zone,
    strikes                        integer              DEFAULT 0,
    is_shadow_banned               boolean              DEFAULT false,
    is_active                      boolean              DEFAULT true,
    is_deleted                     boolean              DEFAULT false,
    CONSTRAINT users_contact_check CHECK (((email IS NOT NULL) OR (mobile_number IS NOT NULL))),
    CONSTRAINT users_pkey PRIMARY KEY (id),
    CONSTRAINT users_firebase_uid_key UNIQUE (firebase_uid),
    CONSTRAINT users_mobile_number_key UNIQUE (mobile_number)
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.work_orders
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- TABLE: public.worker_availability
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_availability (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_id                      uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    availability_mode              VARCHAR              NOT NULL,
    start_date                     date,
    end_date                       date,
    blocked_dates                  ARRAY,
    available_dates                DATE[]               NOT NULL DEFAULT '{}',
    recall_notice_days             integer              DEFAULT 3,
    is_active                      boolean              DEFAULT true,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    minimum_shift_length_hours     integer,
    CONSTRAINT worker_availability_dates_check CHECK (((end_date >= start_date) OR (end_date IS NULL))),
    CONSTRAINT worker_availability_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT worker_availability_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT worker_availability_pkey PRIMARY KEY (id),
    CONSTRAINT worker_availability_worker_company_key UNIQUE (worker_id, company_id)
);

ALTER TABLE public.worker_availability ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.worker_certifications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_certifications (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_id                      uuid                 NOT NULL,
    system_certification_id        uuid,
    custom_name                    VARCHAR,
    expiration_date                date,
    document_url                   text,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    credential_type                credential_type      DEFAULT 'training_cert'::credential_type NOT NULL,
    cert_number                    VARCHAR(100),
    issuing_org                    VARCHAR(200),
    issue_date                     date,
    verified                       boolean              DEFAULT false,
    years_experience               integer,
    appointing_employer            VARCHAR(200),
    CONSTRAINT worker_certifications_name_check CHECK (((system_certification_id IS NOT NULL) OR (custom_name IS NOT NULL))),
    CONSTRAINT worker_certifications_system_certification_id_fkey FOREIGN KEY (system_certification_id) REFERENCES system_certifications(id),
    CONSTRAINT worker_certifications_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT worker_certifications_pkey PRIMARY KEY (id)
);

ALTER TABLE public.worker_certifications ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.worker_profiles
-- -----------------------------------------------------------------------------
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
    home_street_address            TEXT,
    home_formatted_address         TEXT,
    about_me                       TEXT,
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

-- -----------------------------------------------------------------------------
-- TABLE: public.worker_rates
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_rates (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_id                      uuid                 NOT NULL,
    company_id                     uuid                 NOT NULL,
    hourly_rate                    numeric              NOT NULL,
    overtime_rate                  numeric,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    base_pay_rate                  numeric,
    labor_burden_rate              numeric,
    markup_rate                    numeric,
    ot_base_pay_rate               numeric,
    ot_labor_burden_rate           numeric,
    ot_markup_rate                 numeric,
    CONSTRAINT worker_rates_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT worker_rates_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT worker_rates_pkey PRIMARY KEY (id),
    CONSTRAINT worker_rates_worker_id_company_id_key UNIQUE (worker_id, company_id)
);

ALTER TABLE public.worker_rates ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.worker_role_specialties
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_role_specialties (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_role_id                 uuid                 NOT NULL,
    specialty_id                   uuid                 NOT NULL,
    CONSTRAINT worker_role_specialties_specialty_id_fkey FOREIGN KEY (specialty_id) REFERENCES specialties(id),
    CONSTRAINT worker_role_specialties_worker_role_id_fkey FOREIGN KEY (worker_role_id) REFERENCES worker_roles(id),
    CONSTRAINT worker_role_specialties_pkey PRIMARY KEY (id),
    CONSTRAINT worker_role_specialties_worker_role_id_specialty_id_key UNIQUE (worker_role_id, specialty_id)
);

ALTER TABLE public.worker_role_specialties ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.worker_roles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_roles (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    worker_id                      uuid                 NOT NULL,
    trade_id                       uuid                 NOT NULL,
    role_id                        uuid                 NOT NULL,
    role_type                      VARCHAR              NOT NULL,
    years_of_experience            integer              DEFAULT 0,
    average_rating                 numeric,
    review_count                   integer              DEFAULT 0,
    created_at                     TIMESTAMP            DEFAULT now(),
    updated_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT worker_roles_role_type_check CHECK (((role_type)::text = ANY (ARRAY['primary'::text, 'secondary'::text]))),
    CONSTRAINT worker_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT worker_roles_trade_id_fkey FOREIGN KEY (trade_id) REFERENCES trades(id),
    CONSTRAINT worker_roles_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT worker_roles_pkey PRIMARY KEY (id)
);

ALTER TABLE public.worker_roles ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.zip_codes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.zip_codes (
    zip_code                       VARCHAR              NOT NULL,
    latitude                       numeric              NOT NULL,
    longitude                      numeric              NOT NULL,
    city                           VARCHAR,
    state                          VARCHAR,
    created_at                     TIMESTAMP            DEFAULT now(),
    CONSTRAINT zip_codes_pkey PRIMARY KEY (zip_code)
);

ALTER TABLE public.zip_codes ENABLE ROW LEVEL SECURITY;

-- 4. ROW-LEVEL SECURITY (RLS) POLICIES
DROP POLICY IF EXISTS "Users can view relevant bookings" ON public.bookings;
CREATE POLICY "Users can view relevant bookings" ON public.bookings
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (((worker_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.company_id = bookings.borrower_company_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text)))) OR (EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.company_id = bookings.lender_company_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text))))));

DROP POLICY IF EXISTS "Company members can view/manage their cart" ON public.cart_items;
CREATE POLICY "Company members can view/manage their cart" ON public.cart_items
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.company_id = cart_items.borrower_company_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text)))));

DROP POLICY IF EXISTS "Authenticated users can view companies" ON public.companies;
CREATE POLICY "Authenticated users can view companies" ON public.companies
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Users can create companies" ON public.companies;
CREATE POLICY "Users can create companies" ON public.companies
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((auth.uid() IS NOT NULL));

DROP POLICY IF EXISTS "Users can update their companies" ON public.companies;
CREATE POLICY "Users can update their companies" ON public.companies
    FOR UPDATE
    TO authenticated
    USING ((id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

DROP POLICY IF EXISTS "Users can view companies they belong to" ON public.companies;
CREATE POLICY "Users can view companies they belong to" ON public.companies
    FOR SELECT
    TO authenticated
    USING ((id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

DROP POLICY IF EXISTS "Admins/Managers can create invites" ON public.company_invitations;
CREATE POLICY "Admins/Managers can create invites" ON public.company_invitations
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = company_invitations.company_id) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text])))));

DROP POLICY IF EXISTS "Admins/Managers can update their company invitations" ON public.company_invitations;
CREATE POLICY "Admins/Managers can update their company invitations" ON public.company_invitations
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = company_invitations.company_id) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text])))))
    WITH CHECK ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = company_invitations.company_id) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text])))));

DROP POLICY IF EXISTS "Admins/Managers can view their company invitations" ON public.company_invitations;
CREATE POLICY "Admins/Managers can view their company invitations" ON public.company_invitations
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = company_invitations.company_id) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text])))));

DROP POLICY IF EXISTS "Users can update their own invitations" ON public.company_invitations;
CREATE POLICY "Users can update their own invitations" ON public.company_invitations
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING (((email)::text = (auth.jwt() ->> 'email'::text)));

DROP POLICY IF EXISTS "Users can view invitations for their email" ON public.company_invitations;
CREATE POLICY "Users can view invitations for their email" ON public.company_invitations
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (((email)::text = (auth.jwt() ->> 'email'::text)));

DROP POLICY IF EXISTS "Members can view colleagues" ON public.company_members;
CREATE POLICY "Members can view colleagues" ON public.company_members
    FOR SELECT
    TO authenticated
    USING ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

DROP POLICY IF EXISTS "Users can join company with valid invite" ON public.company_members;
CREATE POLICY "Users can join company with valid invite" ON public.company_members
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can view their own memberships" ON public.company_members;
CREATE POLICY "Users can view their own memberships" ON public.company_members
    FOR SELECT
    TO authenticated
    USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "dm_insert" ON public.direct_messages;
CREATE POLICY "dm_insert" ON public.direct_messages
    FOR INSERT
    TO authenticated
    WITH CHECK ((sender_user_id = auth.uid()));

DROP POLICY IF EXISTS "dm_read" ON public.direct_messages;
CREATE POLICY "dm_read" ON public.direct_messages
    FOR SELECT
    TO authenticated
    USING (((sender_user_id = auth.uid()) OR (recipient_company_id IN ( SELECT company_members.company_id
   FROM company_members
  WHERE (company_members.user_id = auth.uid())))));

DROP POLICY IF EXISTS "Users can insert dispute messages for their company's time entr" ON public.dispute_messages;
CREATE POLICY "Users can insert dispute messages for their company's time entr" ON public.dispute_messages
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK (((sender_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM ((company_members cm
     JOIN time_entries te ON ((te.id = dispute_messages.time_entry_id)))
     JOIN bookings b ON ((b.id = te.booking_id)))
  WHERE ((cm.user_id = auth.uid()) AND (cm.company_id = dispute_messages.sender_company_id) AND ((cm.status)::text = 'Active'::text) AND ((cm.company_id = b.borrower_company_id) OR (cm.company_id = b.lender_company_id)))))));

DROP POLICY IF EXISTS "Users can view dispute messages for their company's time entrie" ON public.dispute_messages;
CREATE POLICY "Users can view dispute messages for their company's time entrie" ON public.dispute_messages
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM ((company_members cm
     JOIN time_entries te ON ((te.id = dispute_messages.time_entry_id)))
     JOIN bookings b ON ((b.id = te.booking_id)))
  WHERE ((cm.user_id = auth.uid()) AND ((cm.status)::text = 'Active'::text) AND ((cm.company_id = b.borrower_company_id) OR (cm.company_id = b.lender_company_id))))));

DROP POLICY IF EXISTS "favorites_delete" ON public.favorites;
CREATE POLICY "favorites_delete" ON public.favorites
    FOR DELETE
    TO authenticated
    USING ((user_id = auth.uid()));

DROP POLICY IF EXISTS "favorites_insert" ON public.favorites;
CREATE POLICY "favorites_insert" ON public.favorites
    FOR INSERT
    TO authenticated
    WITH CHECK ((user_id = auth.uid()));

DROP POLICY IF EXISTS "favorites_read" ON public.favorites;
CREATE POLICY "favorites_read" ON public.favorites
    FOR SELECT
    TO authenticated
    USING ((user_id = auth.uid()));

DROP POLICY IF EXISTS "SuperAdmins manage alert settings" ON public.health_alert_settings;
CREATE POLICY "SuperAdmins manage alert settings" ON public.health_alert_settings
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING (true);

DROP POLICY IF EXISTS "SuperAdmins view alert settings" ON public.health_alert_settings;
CREATE POLICY "SuperAdmins view alert settings" ON public.health_alert_settings
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (true);

DROP POLICY IF EXISTS "Service roles insert snapshots" ON public.health_snapshots;
CREATE POLICY "Service roles insert snapshots" ON public.health_snapshots
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK (true);

DROP POLICY IF EXISTS "SuperAdmins view snapshots" ON public.health_snapshots;
CREATE POLICY "SuperAdmins view snapshots" ON public.health_snapshots
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (true);

DROP POLICY IF EXISTS "Users can insert incident reports for their company" ON public.incident_reports;
CREATE POLICY "Users can insert incident reports for their company" ON public.incident_reports
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((company_id = (current_setting('app.current_company_id'::text, true))::uuid));

DROP POLICY IF EXISTS "Users can update incident reports for their company" ON public.incident_reports;
CREATE POLICY "Users can update incident reports for their company" ON public.incident_reports
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((company_id = (current_setting('app.current_company_id'::text, true))::uuid));

DROP POLICY IF EXISTS "Users can view incident reports for their company" ON public.incident_reports;
CREATE POLICY "Users can view incident reports for their company" ON public.incident_reports
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((company_id = (current_setting('app.current_company_id'::text, true))::uuid));

DROP POLICY IF EXISTS "Admins and Managers can manage insurance policies" ON public.insurance_policies;
CREATE POLICY "Admins and Managers can manage insurance policies" ON public.insurance_policies
    FOR ALL
    TO authenticated
    USING (has_role(ARRAY['Admin'::text, 'Manager'::text], company_id))
    WITH CHECK (has_role(ARRAY['Admin'::text, 'Manager'::text], company_id));

DROP POLICY IF EXISTS "Company members can view insurance policies" ON public.insurance_policies;
CREATE POLICY "Company members can view insurance policies" ON public.insurance_policies
    FOR SELECT
    TO authenticated
    USING ((EXISTS ( SELECT 1
   FROM company_members cm
  WHERE ((cm.user_id = auth.uid()) AND (cm.company_id = insurance_policies.company_id) AND ((cm.status)::text = 'Active'::text)))));

DROP POLICY IF EXISTS "Users can insert their own notifications" ON public.notifications;
CREATE POLICY "Users can insert their own notifications" ON public.notifications
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
CREATE POLICY "Users can update their own notifications" ON public.notifications
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "Users can view their own notifications" ON public.notifications;
CREATE POLICY "Users can view their own notifications" ON public.notifications
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "Company members can delete projects" ON public.projects;
CREATE POLICY "Company members can delete projects" ON public.projects
    FOR DELETE
    TO authenticated
    USING ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

DROP POLICY IF EXISTS "Company members can insert projects" ON public.projects;
CREATE POLICY "Company members can insert projects" ON public.projects
    FOR INSERT
    TO authenticated
    WITH CHECK ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

DROP POLICY IF EXISTS "Company members can update projects" ON public.projects;
CREATE POLICY "Company members can update projects" ON public.projects
    FOR UPDATE
    TO authenticated
    USING ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

DROP POLICY IF EXISTS "Company members can view their projects" ON public.projects;
CREATE POLICY "Company members can view their projects" ON public.projects
    FOR SELECT
    TO authenticated
    USING ((company_id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

DROP POLICY IF EXISTS "Workers can view booked projects" ON public.projects;
CREATE POLICY "Workers can view booked projects" ON public.projects
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM bookings
  WHERE ((bookings.project_id = projects.id) AND (bookings.worker_id = auth.uid()) AND ((bookings.status)::text = ANY ((ARRAY['Confirmed'::character varying, 'Active'::character varying])::text[]))))));

DROP POLICY IF EXISTS "Allow read access to role_certifications for all users" ON public.role_certifications;
CREATE POLICY "Allow read access to role_certifications for all users" ON public.role_certifications
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Allow service_role full access on role_certifications" ON public.role_certifications;
CREATE POLICY "Allow service_role full access on role_certifications" ON public.role_certifications
    FOR ALL
    TO TO   s  e  r  v  i  c  e  _  r  o  l  e
    USING (true);

DROP POLICY IF EXISTS "roles_read" ON public.roles;
CREATE POLICY "roles_read" ON public.roles
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Users can manage their company's saved searches" ON public.saved_searches;
CREATE POLICY "Users can manage their company's saved searches" ON public.saved_searches
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = saved_searches.borrower_company_id)))));

DROP POLICY IF EXISTS "specialties_read" ON public.specialties;
CREATE POLICY "specialties_read" ON public.specialties
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "system_certifications_read" ON public.system_certifications;
CREATE POLICY "system_certifications_read" ON public.system_certifications
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Service roles can insert system logs" ON public.system_logs;
CREATE POLICY "Service roles can insert system logs" ON public.system_logs
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK (true);

DROP POLICY IF EXISTS "SuperAdmins can update system logs" ON public.system_logs;
CREATE POLICY "SuperAdmins can update system logs" ON public.system_logs
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.roles ? 'superadmin'::text)))))
    WITH CHECK ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.roles ? 'superadmin'::text)))));

DROP POLICY IF EXISTS "SuperAdmins can view all system logs" ON public.system_logs;
CREATE POLICY "SuperAdmins can view all system logs" ON public.system_logs
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.roles ? 'superadmin'::text)))));

DROP POLICY IF EXISTS "SuperAdmins can insert system settings" ON public.system_settings;
CREATE POLICY "SuperAdmins can insert system settings" ON public.system_settings
    FOR INSERT
    TO authenticated
    WITH CHECK (has_role(ARRAY['SuperAdmin'::text]));

DROP POLICY IF EXISTS "SuperAdmins can update system settings" ON public.system_settings;
CREATE POLICY "SuperAdmins can update system settings" ON public.system_settings
    FOR UPDATE
    TO authenticated
    USING (has_role(ARRAY['SuperAdmin'::text]));

DROP POLICY IF EXISTS "SuperAdmins can view system settings" ON public.system_settings;
CREATE POLICY "SuperAdmins can view system settings" ON public.system_settings
    FOR SELECT
    TO authenticated
    USING (has_role(ARRAY['SuperAdmin'::text]));

DROP POLICY IF EXISTS "Company admins view time entries" ON public.time_entries;
CREATE POLICY "Company admins view time entries" ON public.time_entries
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM company_members
  WHERE ((company_members.user_id = auth.uid()) AND (company_members.company_id = time_entries.company_id)))));

DROP POLICY IF EXISTS "Users manage own time entries" ON public.time_entries;
CREATE POLICY "Users manage own time entries" ON public.time_entries
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "trades_read" ON public.trades;
CREATE POLICY "trades_read" ON public.trades
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Anyone can view listed workers" ON public.users;
CREATE POLICY "Anyone can view listed workers" ON public.users
    FOR SELECT
    TO authenticated
    USING (((user_state)::text = 'Listed'::text));

DROP POLICY IF EXISTS "Users can insert own profile" ON public.users;
CREATE POLICY "Users can insert own profile" ON public.users
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((id = auth.uid()));

DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
CREATE POLICY "Users can update own profile" ON public.users
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((id = auth.uid()));

DROP POLICY IF EXISTS "Users can view fellow company members" ON public.users;
CREATE POLICY "Users can view fellow company members" ON public.users
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (((id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM (company_members cm1
     JOIN company_members cm2 ON ((cm1.company_id = cm2.company_id)))
  WHERE ((cm1.user_id = auth.uid()) AND (cm2.user_id = users.id) AND ((cm1.status)::text = 'Active'::text) AND ((cm2.status)::text = 'Active'::text))))));

DROP POLICY IF EXISTS "Company admins/managers can manage work orders" ON public.work_orders;
CREATE POLICY "Company admins/managers can manage work orders" ON public.work_orders
    FOR ALL
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM (projects
     JOIN company_members ON ((company_members.company_id = projects.company_id)))
  WHERE ((projects.id = work_orders.project_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text) AND (company_members.roles ?| ARRAY['admin'::text, 'manager'::text, 'superadmin'::text])))));

DROP POLICY IF EXISTS "Company members can view their project work orders" ON public.work_orders;
CREATE POLICY "Company members can view their project work orders" ON public.work_orders
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING ((EXISTS ( SELECT 1
   FROM (projects
     JOIN company_members ON ((company_members.company_id = projects.company_id)))
  WHERE ((projects.id = work_orders.project_id) AND (company_members.user_id = auth.uid()) AND ((company_members.status)::text = 'Active'::text)))));

DROP POLICY IF EXISTS "worker_certifications_read" ON public.worker_certifications;
CREATE POLICY "worker_certifications_read" ON public.worker_certifications
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.worker_profiles;
CREATE POLICY "Public profiles are viewable by everyone" ON public.worker_profiles
    FOR SELECT
    TO TO   p  u  b  l  i  c
    USING (true);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.worker_profiles;
CREATE POLICY "Users can insert own profile" ON public.worker_profiles
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((auth.uid() = user_id));

DROP POLICY IF EXISTS "Users can update own profile" ON public.worker_profiles;
CREATE POLICY "Users can update own profile" ON public.worker_profiles
    FOR UPDATE
    TO TO   p  u  b  l  i  c
    USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "Admins and Managers can manage worker rates" ON public.worker_rates;
CREATE POLICY "Admins and Managers can manage worker rates" ON public.worker_rates
    FOR ALL
    TO authenticated
    USING (has_role(ARRAY['Admin'::text, 'Manager'::text], company_id))
    WITH CHECK (has_role(ARRAY['Admin'::text, 'Manager'::text], company_id));

DROP POLICY IF EXISTS "Anyone can view listed worker rates" ON public.worker_rates;
CREATE POLICY "Anyone can view listed worker rates" ON public.worker_rates
    FOR SELECT
    TO authenticated
    USING ((EXISTS ( SELECT 1
   FROM worker_availability wa
  WHERE ((wa.worker_id = worker_rates.worker_id) AND (wa.is_active = true)))));

DROP POLICY IF EXISTS "Lenders view own worker rates" ON public.worker_rates;
CREATE POLICY "Lenders view own worker rates" ON public.worker_rates
    FOR SELECT
    TO authenticated
    USING (has_role(ARRAY['Admin'::text, 'Manager'::text, 'Supervisor'::text, 'Worker'::text], company_id));

DROP POLICY IF EXISTS "worker_role_specialties_read" ON public.worker_role_specialties;
CREATE POLICY "worker_role_specialties_read" ON public.worker_role_specialties
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "worker_roles_read" ON public.worker_roles;
CREATE POLICY "worker_roles_read" ON public.worker_roles
    FOR SELECT
    TO authenticated
    USING (true);

-- 5. DATABASE FUNCTIONS & STORED PROCEDURES
CREATE OR REPLACE FUNCTION public.firebase_uid()
 RETURNS text
 LANGUAGE sql
AS $function$
  SELECT COALESCE(
    current_setting('request.jwt.claims', true)::json->>'sub',
    current_setting('request.jwt.claims', true)::json->>'firebase_uid'
  );
$function$
;

CREATE OR REPLACE FUNCTION public.get_company_analytics_kpis(p_company_id uuid, p_weeks integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_since timestamptz; v_total_revenue numeric := 0; v_total_spend numeric := 0;
  v_total_service_fees numeric := 0; v_total_hours numeric := 0;
  v_active_bookings int := 0; v_total_bookings int := 0;
  v_pending_verifications int := 0; v_chart_data jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = p_company_id AND user_id = auth.uid() AND status = 'Active') THEN
    RAISE EXCEPTION 'Unauthorized to view analytics for this company';
  END IF;
  v_since := CURRENT_DATE - (p_weeks * 7);
  SELECT COUNT(*) INTO v_total_bookings FROM public.bookings WHERE lender_company_id = p_company_id OR borrower_company_id = p_company_id;
  SELECT COALESCE(SUM(worker_payout_amount), 0) / 100.0, COALESCE(SUM(service_fee_amount), 0) / 100.0 INTO v_total_revenue, v_total_service_fees FROM public.bookings WHERE lender_company_id = p_company_id;
  SELECT COALESCE(SUM(total_amount), 0) / 100.0 INTO v_total_spend FROM public.bookings WHERE borrower_company_id = p_company_id;
  SELECT COUNT(*) INTO v_active_bookings FROM public.bookings WHERE (lender_company_id = p_company_id OR borrower_company_id = p_company_id) AND status IN ('Confirmed', 'Active');
  SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (clock_out - clock_in))/3600.0 - (COALESCE(total_break_minutes, 0)/60.0)), 0) INTO v_total_hours FROM public.time_entries WHERE company_id = p_company_id AND status IN ('Verified', 'Auto-Approved');
  SELECT COUNT(*) INTO v_pending_verifications FROM public.time_entries WHERE company_id = p_company_id AND status = 'Pending' AND is_draft = false;
  WITH weeks AS (SELECT generate_series(date_trunc('week', v_since), date_trunc('week', CURRENT_DATE), '1 week'::interval) AS week_start),
  booking_stats AS (SELECT date_trunc('week', created_at) AS week_start, COUNT(*) AS bookings_count, SUM(CASE WHEN lender_company_id = p_company_id THEN COALESCE(worker_payout_amount, 0) ELSE 0 END) / 100.0 AS revenue, SUM(CASE WHEN borrower_company_id = p_company_id THEN COALESCE(total_amount, 0) ELSE 0 END) / 100.0 AS spend FROM public.bookings WHERE (lender_company_id = p_company_id OR borrower_company_id = p_company_id) AND created_at >= date_trunc('week', v_since) GROUP BY 1),
  time_stats AS (SELECT date_trunc('week', clock_in) AS week_start, SUM(EXTRACT(EPOCH FROM (clock_out - clock_in))/3600.0 - (COALESCE(total_break_minutes, 0)/60.0)) AS hours FROM public.time_entries WHERE company_id = p_company_id AND clock_in >= date_trunc('week', v_since) AND status IN ('Verified', 'Auto-Approved') GROUP BY 1)
  SELECT jsonb_agg(jsonb_build_object('weekLabel', to_char(w.week_start, 'Mon FMDD'), 'revenue', COALESCE(b.revenue, 0), 'spend', COALESCE(b.spend, 0), 'bookings', COALESCE(b.bookings_count, 0), 'hours', COALESCE(t.hours, 0)) ORDER BY w.week_start ASC) INTO v_chart_data FROM weeks w LEFT JOIN booking_stats b ON w.week_start = b.week_start LEFT JOIN time_stats t ON w.week_start = t.week_start;
  RETURN jsonb_build_object('kpis', jsonb_build_object('activeBookings', v_active_bookings, 'pendingVerifications', v_pending_verifications, 'totalHours', v_total_hours, 'totalRevenue', v_total_revenue, 'totalSpend', v_total_spend, 'totalServiceFees', v_total_service_fees, 'totalBookings', v_total_bookings), 'chartData', COALESCE(v_chart_data, '[]'::jsonb));
END;$function$
;

CREATE OR REPLACE FUNCTION public.get_company_top_workers(p_company_id uuid, p_weeks integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE v_since timestamptz; v_result jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = p_company_id AND user_id = auth.uid() AND status = 'Active') THEN
    RAISE EXCEPTION 'Unauthorized to view analytics for this company';
  END IF;
  v_since := CURRENT_DATE - (p_weeks * 7);
  SELECT jsonb_agg(jsonb_build_object('name', u.full_name, 'avatar_url', u.avatar_url, 'hours', agg.total_hours, 'payout', agg.total_payout)) INTO v_result
  FROM (SELECT user_id, SUM(EXTRACT(EPOCH FROM (clock_out - clock_in))/3600.0 - (COALESCE(total_break_minutes, 0)/60.0)) AS total_hours, SUM(COALESCE(payout_amount, 0)) / 100.0 AS total_payout FROM public.time_entries WHERE company_id = p_company_id AND clock_in >= v_since AND status IN ('Verified', 'Auto-Approved') GROUP BY user_id ORDER BY total_hours DESC LIMIT 5) agg JOIN public.users u ON agg.user_id = u.id;
  RETURN COALESCE(v_result, '[]'::jsonb);
END;$function$
;

CREATE OR REPLACE FUNCTION public.get_lender_company_metrics(company_ids uuid[])
 RETURNS TABLE(company_id uuid, fulfillment_score numeric, total_bookings bigint, reliable_partner boolean)
 LANGUAGE plpgsql
AS $function$
BEGIN
    RETURN QUERY SELECT b.lender_company_id AS company_id,
        CASE WHEN COUNT(*) < 5 THEN NULL ELSE ROUND((1.0 - COUNT(*) FILTER (WHERE b.status = 'Cancelled' AND EXISTS (SELECT 1 FROM company_members cm WHERE cm.user_id = b.cancelled_by AND cm.company_id = b.lender_company_id AND cm.status = 'Active'))::NUMERIC / NULLIF(COUNT(*), 0)::NUMERIC) * 100, 1) END AS fulfillment_score,
        COUNT(*) AS total_bookings,
        CASE WHEN COUNT(*) < 5 THEN FALSE ELSE ((1.0 - COUNT(*) FILTER (WHERE b.status = 'Cancelled' AND EXISTS (SELECT 1 FROM company_members cm WHERE cm.user_id = b.cancelled_by AND cm.company_id = b.lender_company_id AND cm.status = 'Active'))::NUMERIC / NULLIF(COUNT(*), 0)::NUMERIC) * 100) > 95 END AS reliable_partner
    FROM bookings b WHERE b.lender_company_id = ANY(company_ids) AND b.status IN ('Confirmed', 'Active', 'Completed', 'Cancelled') GROUP BY b.lender_company_id;
END;$function$
;

CREATE OR REPLACE FUNCTION public.get_my_company_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  SELECT cm.company_id FROM public.company_members cm 
  WHERE cm.user_id = auth.uid() AND cm.status = 'Active';
$function$
;

CREATE OR REPLACE FUNCTION public.get_primary_active_membership(p_user_id uuid)
 RETURNS TABLE(company_id uuid, roles jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  -- Return admin/owner company first; fall back to first active membership
  (
    SELECT cm.company_id, cm.roles
    FROM company_members cm
    WHERE cm.user_id = p_user_id
      AND cm.status = 'Active'
      AND cm.roles ?| ARRAY['admin', 'superadmin', 'manager', 'supervisor']
    ORDER BY cm.created_at ASC
    LIMIT 1
  )
  UNION ALL
  (
    SELECT cm.company_id, cm.roles
    FROM company_members cm
    WHERE cm.user_id = p_user_id
      AND cm.status = 'Active'
      AND NOT (cm.roles ?| ARRAY['admin', 'superadmin', 'manager', 'supervisor'])
    ORDER BY cm.created_at ASC
    LIMIT 1
  )
  LIMIT 1;
$function$
;

CREATE OR REPLACE FUNCTION public.get_worker_on_time_pct(worker_ids uuid[])
 RETURNS TABLE(worker_id uuid, on_time_pct numeric, total_shifts bigint, on_time_shifts bigint)
 LANGUAGE plpgsql
AS $function$
BEGIN
    RETURN QUERY EXECUTE $q$ SELECT tl.worker_id, CASE WHEN COUNT(*) = 0 THEN NULL ELSE ROUND((COUNT(*) FILTER (WHERE tl.clock_in_time <= (b.start_time + INTERVAL '5 minutes'))::NUMERIC / COUNT(*)::NUMERIC) * 100, 1) END AS on_time_pct, COUNT(*) AS total_shifts, COUNT(*) FILTER (WHERE tl.clock_in_time <= (b.start_time + INTERVAL '5 minutes')) AS on_time_shifts FROM time_log tl JOIN bookings b ON b.id = tl.booking_id WHERE tl.worker_id = ANY($1) AND tl.status IN ('Verified', 'Pending_Verification') GROUP BY tl.worker_id $q$ USING worker_ids;
EXCEPTION WHEN undefined_table THEN RETURN;
END;$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url)
  VALUES (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.users.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.users.avatar_url);
  RETURN new;
END;$function$
;

CREATE OR REPLACE FUNCTION public.has_role(required_roles text[], check_company_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.company_members cm
        CROSS JOIN LATERAL jsonb_array_elements_text(cm.roles) AS r
        WHERE cm.user_id = auth.uid()
        AND cm.status = 'Active'
        AND (check_company_id IS NULL OR cm.company_id = check_company_id)
        AND LOWER(r) IN (SELECT LOWER(x) FROM unnest(required_roles) x)
    );
END;$function$
;
-- =============================================================================
-- Migration: 20260820000001_performance_indexes.sql
-- Purpose: Canonical performance and lookup indexes for public schema tables
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_bookings_borrower_company_id ON public.bookings USING btree (borrower_company_id);
CREATE INDEX IF NOT EXISTS idx_bookings_lender_company_id ON public.bookings USING btree (lender_company_id);
CREATE INDEX IF NOT EXISTS idx_bookings_project_id ON public.bookings USING btree (project_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings USING btree (status);
CREATE INDEX IF NOT EXISTS idx_bookings_weekly_payment ON public.bookings USING btree (payment_type, status, funded_period_end) WHERE ((payment_type)::text = 'Weekly_Progress'::text);
CREATE INDEX IF NOT EXISTS idx_bookings_worker_id ON public.bookings USING btree (worker_id);

CREATE INDEX IF NOT EXISTS idx_cart_items_borrower ON public.cart_items USING btree (borrower_company_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_project_id ON public.cart_items USING btree (project_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_work_order ON public.cart_items USING btree (work_order_id);

CREATE INDEX IF NOT EXISTS idx_companies_ein ON public.companies USING btree (ein);
CREATE INDEX IF NOT EXISTS idx_companies_stripe_subscription_id ON public.companies USING btree (stripe_subscription_id);
CREATE INDEX IF NOT EXISTS idx_companies_subscription_status ON public.companies USING btree (subscription_status);
CREATE UNIQUE INDEX IF NOT EXISTS unique_company_name_idx ON public.companies USING btree (lower(name));

CREATE INDEX IF NOT EXISTS idx_company_break_lunch_policies_company_id ON public.company_break_lunch_policies USING btree (company_id);
CREATE INDEX IF NOT EXISTS idx_company_break_lunch_policies_company_jurisdiction ON public.company_break_lunch_policies USING btree (company_id, jurisdiction_id);
CREATE INDEX IF NOT EXISTS idx_company_break_lunch_policies_jurisdiction_id ON public.company_break_lunch_policies USING btree (jurisdiction_id);

CREATE INDEX IF NOT EXISTS idx_company_invitations_company_id ON public.company_invitations USING btree (company_id);
CREATE INDEX IF NOT EXISTS idx_company_invitations_email ON public.company_invitations USING btree (email);
CREATE INDEX IF NOT EXISTS idx_company_invitations_token ON public.company_invitations USING btree (status);

CREATE INDEX IF NOT EXISTS idx_company_members_company_id ON public.company_members USING btree (company_id);
CREATE INDEX IF NOT EXISTS idx_company_members_roles ON public.company_members USING gin (roles);
CREATE INDEX IF NOT EXISTS idx_company_members_status ON public.company_members USING btree (status);
CREATE INDEX IF NOT EXISTS idx_company_members_user_id ON public.company_members USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_dm_recipient ON public.direct_messages USING btree (recipient_company_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dm_sender ON public.direct_messages USING btree (sender_company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_favorites_user ON public.favorites USING btree (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_incident_reports_booking_id ON public.incident_reports USING btree (booking_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_company_id ON public.incident_reports USING btree (company_id);
CREATE INDEX IF NOT EXISTS idx_incident_reports_reported_by ON public.incident_reports USING btree (reported_by);

CREATE INDEX IF NOT EXISTS idx_insurance_policies_company_id ON public.insurance_policies USING btree (company_id);
CREATE INDEX IF NOT EXISTS idx_insurance_policies_type_active ON public.insurance_policies USING btree (company_id, insurance_type, is_active) WHERE (is_active = true);

CREATE INDEX IF NOT EXISTS idx_onboarding_sessions_company_id ON public.onboarding_sessions USING btree (company_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_sessions_user_id ON public.onboarding_sessions USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_projects_company_id ON public.projects USING btree (company_id);
CREATE INDEX IF NOT EXISTS idx_projects_jurisdiction_id ON public.projects USING btree (jurisdiction_id);

CREATE INDEX IF NOT EXISTS idx_saved_searches_active ON public.saved_searches USING btree (is_active) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_saved_searches_alert_preference ON public.saved_searches USING btree (alert_preference);
CREATE INDEX IF NOT EXISTS idx_saved_searches_borrower ON public.saved_searches USING btree (borrower_company_id);

CREATE INDEX IF NOT EXISTS system_logs_created_at_idx ON public.system_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS system_logs_level_idx ON public.system_logs USING btree (level);
CREATE INDEX IF NOT EXISTS system_logs_resolved_idx ON public.system_logs USING btree (resolved);
CREATE INDEX IF NOT EXISTS system_logs_service_idx ON public.system_logs USING btree (service);

CREATE INDEX IF NOT EXISTS idx_user_agreements_type ON public.user_agreements USING btree (agreement_type);
CREATE INDEX IF NOT EXISTS idx_user_agreements_user_id ON public.user_agreements USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON public.user_preferences USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users USING btree (email);
CREATE INDEX IF NOT EXISTS idx_users_firebase_uid ON public.users USING btree (firebase_uid);
CREATE INDEX IF NOT EXISTS idx_users_mobile_number ON public.users USING btree (mobile_number);
CREATE INDEX IF NOT EXISTS idx_users_user_state ON public.users USING btree (user_state);

CREATE INDEX IF NOT EXISTS idx_work_orders_project_id ON public.work_orders USING btree (project_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_status ON public.work_orders USING btree (status);

CREATE INDEX IF NOT EXISTS idx_worker_availability_dates ON public.worker_availability USING btree (start_date, end_date) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_worker_availability_worker_id ON public.worker_availability USING btree (worker_id);

CREATE INDEX IF NOT EXISTS idx_worker_profiles_skills ON public.worker_profiles USING gin (skills);
CREATE INDEX IF NOT EXISTS idx_worker_profiles_trade ON public.worker_profiles USING btree (trade);
CREATE INDEX IF NOT EXISTS idx_worker_profiles_user_id ON public.worker_profiles USING btree (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_worker_primary_role ON public.worker_roles USING btree (worker_id) WHERE ((role_type)::text = 'primary'::text);

CREATE INDEX IF NOT EXISTS idx_zip_codes_coordinates ON public.zip_codes USING btree (latitude, longitude);

-- -----------------------------------------------------------------------------
-- TABLE: public.cancellation_tiers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cancellation_tiers (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    name                           VARCHAR              NOT NULL UNIQUE,
    tier_level                     integer              NOT NULL UNIQUE,
    fee_pct_lt_12h                 numeric              NOT NULL DEFAULT 50,
    fee_pct_12_24h                 numeric              NOT NULL DEFAULT 0,
    fee_pct_24_48h                 numeric              NOT NULL DEFAULT 0,
    fee_pct_48_72h                 numeric              NOT NULL DEFAULT 0,
    fee_pct_gt_72h                 numeric              NOT NULL DEFAULT 0,
    recall_notice_window           VARCHAR              NOT NULL DEFAULT '12h_to_24h',
    is_active                      boolean              DEFAULT true                   NOT NULL,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    updated_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT cancellation_tiers_pkey PRIMARY KEY (id)
);

ALTER TABLE public.cancellation_tiers ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.account_health_ledger
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.account_health_ledger (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    company_id                     uuid                 NOT NULL,
    booking_id                     uuid,
    user_id                        uuid,
    event_type                     VARCHAR              NOT NULL,
    score_delta                    integer              NOT NULL,
    score_before                   integer              NOT NULL,
    score_after                    integer              NOT NULL,
    reason                         text,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT account_health_ledger_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT account_health_ledger_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id),
    CONSTRAINT account_health_ledger_pkey PRIMARY KEY (id)
);

ALTER TABLE public.account_health_ledger ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- TABLE: public.booking_shifts
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_shifts (
    id                             uuid                 DEFAULT gen_random_uuid()      NOT NULL,
    booking_id                     uuid                 NOT NULL,
    shift_date                     date                 NOT NULL,
    start_time                     time without time zone NOT NULL,
    end_time                       time without time zone NOT NULL,
    scheduled_hours                numeric              NOT NULL DEFAULT 8,
    actual_hours_worked            numeric              NOT NULL DEFAULT 0,
    status                         VARCHAR              NOT NULL DEFAULT 'Scheduled',
    cancelled_at                   timestamp with time zone,
    cancelled_by                   uuid,
    cancellation_reason_code       VARCHAR,
    cancellation_fault             VARCHAR,
    fee_percentage                 numeric              DEFAULT 0,
    shift_labor_value_cents        bigint               NOT NULL DEFAULT 0,
    refund_amount_cents            bigint               NOT NULL DEFAULT 0,
    penalty_amount_cents           bigint               NOT NULL DEFAULT 0,
    is_weather_flagged             boolean              NOT NULL DEFAULT false,
    contest_deadline_at            timestamp with time zone,
    attendance_confirmed_at        timestamp with time zone,
    supervisor_clock_in_at         timestamp with time zone,
    worker_clock_in_at             timestamp with time zone,
    created_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    updated_at                     timestamp with time zone DEFAULT now()              NOT NULL,
    CONSTRAINT booking_shifts_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT booking_shifts_pkey PRIMARY KEY (id)
);

ALTER TABLE public.booking_shifts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_booking_shifts_booking_id ON public.booking_shifts(booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_shifts_shift_date ON public.booking_shifts(shift_date);
CREATE INDEX IF NOT EXISTS idx_account_health_ledger_company_id ON public.account_health_ledger(company_id);

