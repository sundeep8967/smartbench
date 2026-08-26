-- Migration: Add credential verification status to worker_certifications
-- Worker submits credential → status = 'pending'
-- Admin approves → status = 'approved', or rejects → status = 'rejected' with optional note

ALTER TABLE worker_certifications
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS admin_note TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Back-fill: anything already marked verified=true → approved
UPDATE worker_certifications
  SET verification_status = 'approved', verified_at = NOW()
  WHERE verified = TRUE AND verification_status = 'pending';

-- Index for admin queue queries
CREATE INDEX IF NOT EXISTS idx_worker_certs_verification_status
  ON worker_certifications(verification_status);
