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
