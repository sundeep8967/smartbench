-- Add display_order to specialties
ALTER TABLE public.specialties ADD COLUMN display_order INTEGER DEFAULT 0;

-- Add display_order to system_certifications
ALTER TABLE public.system_certifications ADD COLUMN display_order INTEGER DEFAULT 0;

