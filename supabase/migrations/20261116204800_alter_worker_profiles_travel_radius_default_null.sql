-- Migration: Alter worker_profiles travel radius default to NULL
-- Prevents unconfigured profiles from defaulting to 50 miles on initial profile upsert.

ALTER TABLE public.worker_profiles 
    ALTER COLUMN travel_radius_miles DROP DEFAULT,
    ALTER COLUMN travel_radius_miles SET DEFAULT NULL,
    ALTER COLUMN max_travel_distance_miles DROP DEFAULT,
    ALTER COLUMN max_travel_distance_miles SET DEFAULT NULL;

-- Reset unconfigured worker profiles where marketplace preferences were never actively set
-- (i.e. earliest_start_time and latest_end_time are null and default 50 was automatically assigned)
UPDATE public.worker_profiles
SET travel_radius_miles = NULL,
    max_travel_distance_miles = NULL
WHERE earliest_start_time IS NULL 
  AND latest_end_time IS NULL
  AND (travel_radius_miles = 50 OR travel_radius_miles IS NULL);

