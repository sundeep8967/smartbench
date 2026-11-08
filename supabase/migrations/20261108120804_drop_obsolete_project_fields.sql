-- Drop obsolete rigid fields from public.projects (consolidated into project_description, meeting_instructions, and map coordinates)
ALTER TABLE public.projects 
    DROP COLUMN IF EXISTS meeting_location_type,
    DROP COLUMN IF EXISTS required_attire,
    DROP COLUMN IF EXISTS required_attire_details;

