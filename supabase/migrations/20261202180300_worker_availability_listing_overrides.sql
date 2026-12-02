-- Add per-worker listing policy override columns to worker_availability
ALTER TABLE public.worker_availability
  ADD COLUMN IF NOT EXISTS trial_policy character varying NULL,
  ADD COLUMN IF NOT EXISTS no_show_fee_hours numeric NULL,
  ADD COLUMN IF NOT EXISTS cancellation_tier_id uuid NULL REFERENCES public.cancellation_tiers(id);
