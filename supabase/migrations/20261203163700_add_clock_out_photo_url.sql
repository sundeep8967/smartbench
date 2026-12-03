-- Add end-of-shift photo URL column for Worker Clock Out verification (State I)
ALTER TABLE public.time_entries
ADD COLUMN IF NOT EXISTS clock_out_photo_url text;
