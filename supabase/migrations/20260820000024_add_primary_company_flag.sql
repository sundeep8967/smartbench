-- Migration: add is_primary_company flag to company_members
-- This enables clean multi-tenant dual-role support:
--   status = 'Active' for ALL accepted memberships
--   is_primary_company = true  → user's own company (Admin/Superadmin seat)
--   is_primary_company = false → secondary worker memberships in other companies

-- Step 1: Add the column (defaults true so all existing rows are safe)
ALTER TABLE company_members
ADD COLUMN IF NOT EXISTS is_primary_company boolean NOT NULL DEFAULT true;

-- Step 2: For users with multiple Active rows, keep the earliest-joined as primary
--         and set all later ones to false
WITH ranked AS (
    SELECT
        id,
        ROW_NUMBER() OVER (
            PARTITION BY user_id
            ORDER BY created_at ASC
        ) AS rn
    FROM company_members
    WHERE status = 'Active'
)
UPDATE company_members
SET is_primary_company = (ranked.rn = 1)
FROM ranked
WHERE company_members.id = ranked.id;

-- Step 3: Convert the temporary 'Member' workaround rows to proper Active secondary rows
UPDATE company_members
SET
    status = 'Active',
    is_primary_company = false
WHERE status = 'Member';
