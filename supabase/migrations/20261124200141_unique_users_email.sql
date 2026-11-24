-- Migration: Enforce case-insensitive unique email on public.users
-- Prevents duplicate user rows from being created for the same email address.

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique
ON public.users (LOWER(TRIM(email)));
