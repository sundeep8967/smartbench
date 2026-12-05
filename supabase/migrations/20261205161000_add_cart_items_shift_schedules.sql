-- Persist custom per-date shift_schedules and default shift_hours on cart_items
ALTER TABLE public.cart_items
    ADD COLUMN IF NOT EXISTS shift_hours numeric,
    ADD COLUMN IF NOT EXISTS shift_schedules jsonb NOT NULL DEFAULT '{}'::jsonb;
