-- Add full_name column to company_invitations
ALTER TABLE public.company_invitations
ADD COLUMN IF NOT EXISTS full_name TEXT;
