-- Migration: Add role_certifications junction table for many-to-many role-to-cert mapping
-- Matches the "Global Library" relational architecture described in Catalog.md

CREATE TABLE IF NOT EXISTS public.role_certifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  system_certification_id UUID NOT NULL REFERENCES public.system_certifications(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(role_id, system_certification_id)
);

-- Enable RLS
ALTER TABLE public.role_certifications ENABLE ROW LEVEL SECURITY;

-- Allow read access to all authenticated users
CREATE POLICY "Allow read access to role_certifications for all users"
  ON public.role_certifications
  FOR SELECT
  TO authenticated
  USING (true);

-- Allow full access for service_role and admin operations
CREATE POLICY "Allow service_role full access on role_certifications"
  ON public.role_certifications
  FOR ALL
  TO service_role
  USING (true);
