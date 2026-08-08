-- Migration to link Certifications to Roles and Trades
-- 1. Wipe existing global certifications (and dependent worker certifications)
DELETE FROM public.worker_certifications;
DELETE FROM public.system_certifications;

-- 2. Add foreign key columns
ALTER TABLE public.system_certifications
ADD COLUMN IF NOT EXISTS trade_id UUID REFERENCES public.trades(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS role_id UUID REFERENCES public.roles(id) ON DELETE CASCADE;

-- 3. Make them required (Optional, but good for data integrity based on our new rule)
-- We will only make role_id NOT NULL because trade_id can be inferred, but let's enforce both.
ALTER TABLE public.system_certifications
ALTER COLUMN trade_id SET NOT NULL,
ALTER COLUMN role_id SET NOT NULL;
