-- Migration: Sync missing UNIQUE constraints from lower org to production
-- These constraints existed in the lower env but were never captured in migration files.
-- Applied to production on 2026-08-05 after schema drift analysis.

-- Fix upsert on worker_availability (the original bug causing the 500 error)
ALTER TABLE worker_availability DROP CONSTRAINT IF EXISTS unique_worker_availability;
ALTER TABLE worker_availability 
ADD CONSTRAINT IF NOT EXISTS worker_availability_worker_company_key UNIQUE (worker_id, company_id);

-- Fix upsert on cart_items
ALTER TABLE cart_items 
ADD CONSTRAINT IF NOT EXISTS cart_items_work_order_id_worker_id_key UNIQUE (work_order_id, worker_id);

-- Fix upsert on company_break_lunch_policies
ALTER TABLE company_break_lunch_policies 
ADD CONSTRAINT IF NOT EXISTS unique_company_jurisdiction_policy UNIQUE (company_id, jurisdiction_id);

-- Fix upsert on company_members
ALTER TABLE company_members 
ADD CONSTRAINT IF NOT EXISTS company_members_user_id_company_id_key UNIQUE (user_id, company_id);

-- Fix upsert on favorites
ALTER TABLE favorites 
ADD CONSTRAINT IF NOT EXISTS favorites_user_id_worker_id_key UNIQUE (user_id, worker_id);

-- Fix upsert on roles
ALTER TABLE roles 
ADD CONSTRAINT IF NOT EXISTS roles_trade_id_name_key UNIQUE (trade_id, name);

-- Fix upsert on specialties (remove duplicates first if any exist, then add constraint)
DELETE FROM specialties WHERE id IN (
    SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY trade_id, role_id, name ORDER BY created_at ASC) AS rn
        FROM specialties
    ) ranked WHERE rn > 1
);
ALTER TABLE specialties 
ADD CONSTRAINT IF NOT EXISTS specialties_trade_id_role_id_name_key UNIQUE (trade_id, role_id, name);

-- Fix upsert on worker_rates
ALTER TABLE worker_rates 
ADD CONSTRAINT IF NOT EXISTS worker_rates_worker_id_company_id_key UNIQUE (worker_id, company_id);

-- Fix upsert on worker_role_specialties
ALTER TABLE worker_role_specialties 
ADD CONSTRAINT IF NOT EXISTS worker_role_specialties_worker_role_id_specialty_id_key UNIQUE (worker_role_id, specialty_id);
