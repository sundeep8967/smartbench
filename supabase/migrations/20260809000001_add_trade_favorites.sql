-- Migration to add is_favorite to trades
ALTER TABLE public.trades
ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN DEFAULT false;
