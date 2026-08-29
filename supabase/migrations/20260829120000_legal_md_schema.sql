-- =============================================================================
-- Migration: legal_md_schema
-- Timestamp: 20260829120000
-- Purpose: Schema additions required by docs/Legal.md
--   1. companies: add company_rep_delegation_id, allow_fallback_borrower_extra_time,
--                 insurance_compliance_status
--   2. insurance_policies: add Automobile Liability support + all detailed fields
--                          (carrier, policy_number, limits, coverage types) per §5
--   3. agreement_templates: new table for Super Admin agreements editor (§1D)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. COMPANIES — new columns
-- -----------------------------------------------------------------------------

-- Single delegation tier for booking approval authority (Legal.md §4)
ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS company_rep_delegation_id UUID
        REFERENCES public.company_members(id) ON DELETE SET NULL;

-- New Company Settings > Policies toggle (Legal.md §5)
ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS allow_fallback_borrower_extra_time BOOLEAN NOT NULL DEFAULT false;

-- Computed compliance badge (Legal.md §5 Blanket vs. Fallback table)
-- Values: 'pending' | 'verified_unrestricted' | 'verified_restricted' | 'action_required'
ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS insurance_compliance_status VARCHAR NOT NULL DEFAULT 'pending';

ALTER TABLE public.companies
    DROP CONSTRAINT IF EXISTS companies_insurance_compliance_status_check;

ALTER TABLE public.companies
    ADD CONSTRAINT companies_insurance_compliance_status_check
        CHECK (insurance_compliance_status IN ('pending','verified_unrestricted','verified_restricted','action_required'));

-- -----------------------------------------------------------------------------
-- 2. INSURANCE_POLICIES — extend with all fields from Legal.md §5
-- -----------------------------------------------------------------------------

-- Shared fields (all 3 types)
ALTER TABLE public.insurance_policies
    ADD COLUMN IF NOT EXISTS carrier_name            VARCHAR,
    ADD COLUMN IF NOT EXISTS policy_number           VARCHAR,
    ADD COLUMN IF NOT EXISTS blanket_waiver_of_subrogation BOOLEAN;

-- CGL-specific (Legal.md §5 Section 1)
ALTER TABLE public.insurance_policies
    ADD COLUMN IF NOT EXISTS per_occurrence_limit    NUMERIC,
    ADD COLUMN IF NOT EXISTS general_aggregate_limit NUMERIC,
    ADD COLUMN IF NOT EXISTS additional_insured_type VARCHAR;

-- Workers' Comp-specific (Legal.md §5 Section 2)
ALTER TABLE public.insurance_policies
    ADD COLUMN IF NOT EXISTS wc_part1_type           VARCHAR,
    ADD COLUMN IF NOT EXISTS wc_part2_employer_liability_limit NUMERIC,
    ADD COLUMN IF NOT EXISTS wc_part3_other_states   VARCHAR,
    ADD COLUMN IF NOT EXISTS wc_specific_states      TEXT[],
    ADD COLUMN IF NOT EXISTS aee_coverage_type       VARCHAR;

-- Automobile Liability-specific (Legal.md §5 Section 3)
ALTER TABLE public.insurance_policies
    ADD COLUMN IF NOT EXISTS auto_covered_autos      TEXT[],
    ADD COLUMN IF NOT EXISTS auto_csl_limit          NUMERIC,
    ADD COLUMN IF NOT EXISTS auto_additional_insured BOOLEAN;

-- Allow 'Automobile_Liability' as a valid insurance_type
ALTER TABLE public.insurance_policies
    DROP CONSTRAINT IF EXISTS insurance_policies_insurance_type_check;

ALTER TABLE public.insurance_policies
    ADD CONSTRAINT insurance_policies_insurance_type_check
        CHECK (insurance_type IN ('General_Liability','Workers_Compensation','Automobile_Liability'));

-- -----------------------------------------------------------------------------
-- 3. AGREEMENT_TEMPLATES — new table for Super Admin Agreements editor (§1D)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.agreement_templates (
    id                  UUID            DEFAULT gen_random_uuid() NOT NULL,
    agreement_key       VARCHAR         NOT NULL,
    display_name        VARCHAR         NOT NULL,
    body_text           TEXT            NOT NULL DEFAULT '',
    version             VARCHAR         NOT NULL DEFAULT '1.0',
    available_variables TEXT[]          NOT NULL DEFAULT '{}',
    updated_at          TIMESTAMP       DEFAULT now(),
    updated_by          UUID            REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT agreement_templates_pkey PRIMARY KEY (id),
    CONSTRAINT agreement_templates_agreement_key_key UNIQUE (agreement_key)
);

ALTER TABLE public.agreement_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Superadmins can manage agreement templates" ON public.agreement_templates;
CREATE POLICY "Superadmins can manage agreement templates"
    ON public.agreement_templates
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.company_members cm
            WHERE cm.user_id = auth.uid()
              AND 'superadmin' = ANY(cm.roles::text[])
              AND cm.status = 'Active'
        )
    );

-- -----------------------------------------------------------------------------
-- 4. SEED agreement_templates with the 8 documents from Legal.md §1A
-- -----------------------------------------------------------------------------

INSERT INTO public.agreement_templates (agreement_key, display_name, available_variables) VALUES
    ('PP',   'Privacy Policy',                        ARRAY[]::TEXT[]),
    ('DPA',  'Data Processing Agreement',             ARRAY[]::TEXT[]),
    ('CoC',  'Code of Conduct & AUP',                ARRAY[]::TEXT[]),
    ('WToU', 'Worker Terms of Use',                   ARRAY[]::TEXT[]),
    ('CToU', 'Company Terms of Use (Master Secondment Agreement)', ARRAY['designee_name']::TEXT[]),
    ('SWO',  'Secondment Work Order',                 ARRAY['borrowing_company_legal_name','lending_company_legal_name','dispatched_worker_legal_name','booking_id','project_worksite_address','project_timezone','booking_start_date','booking_end_date','marketplace_hourly_rate','all_inclusive_billing_rate','service_fee_percentage','initial_transaction_charge','overtime_rate_snapshot','supervisor_name','safety_orientation_supervisor_confirmed_timestamp_utc','safety_orientation_worker_confirmed_timestamp_utc']::TEXT[]),
    ('SD',   'Same-Day Booking SLA',                  ARRAY[]::TEXT[]),
    ('LT',   'Long-Term Booking SLA',                 ARRAY[]::TEXT[])
ON CONFLICT (agreement_key) DO NOTHING;
