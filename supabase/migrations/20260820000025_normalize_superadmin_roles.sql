-- Migration: Normalize SuperAdmin roles to canonical lowercase and ensure company admin role is included
UPDATE company_members
SET roles = '["admin", "superadmin"]'::jsonb
WHERE user_id IN (
    SELECT id FROM users WHERE email IN ('sundeep8967@gmail.com', 'peter.wegier@gmail.com')
) AND is_primary_company = true;
