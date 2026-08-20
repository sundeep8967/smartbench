-- ==============================================================================
-- Table: public.companies
-- ==============================================================================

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
    CONSTRAINT companies_kyb_status_check CHECK ((kyb_status = ANY (ARRAY['pending'::text, 'verified'::text, 'failed'::text]))),
    CONSTRAINT companies_subscription_plan_check CHECK ((subscription_plan = ANY (ARRAY['monthly'::text, 'annual'::text, NULL::text]))),
    CONSTRAINT companies_subscription_status_check CHECK ((subscription_status = ANY (ARRAY['trial'::text, 'active'::text, 'past_due'::text, 'canceled'::text, 'none'::text]))),
    CONSTRAINT companies_type_check CHECK ((type = ANY (ARRAY['solopreneur'::text, 'company'::text]))),
    CONSTRAINT companies_pkey PRIMARY KEY (id),
    CONSTRAINT companies_stripe_account_id_key UNIQUE (stripe_account_id)
);

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- Row-Level Security Policies for public.companies
CREATE POLICY "Authenticated users can view companies" ON public.companies
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Users can create companies" ON public.companies
    FOR INSERT
    TO TO   p  u  b  l  i  c
    WITH CHECK ((auth.uid() IS NOT NULL));

CREATE POLICY "Users can update their companies" ON public.companies
    FOR UPDATE
    TO authenticated
    USING ((id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));

CREATE POLICY "Users can view companies they belong to" ON public.companies
    FOR SELECT
    TO authenticated
    USING ((id IN ( SELECT get_my_company_ids() AS get_my_company_ids)));
