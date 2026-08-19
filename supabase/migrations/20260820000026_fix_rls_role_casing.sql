-- Migration: Fix case sensitivity in RLS policies for work_orders and system_logs

-- 1. work_orders
DROP POLICY IF EXISTS "Company admins/managers can manage work orders" ON work_orders;
CREATE POLICY "Company admins/managers can manage work orders"
ON work_orders
FOR ALL
TO public
USING (
    EXISTS (
        SELECT 1 FROM projects
        JOIN company_members ON company_members.company_id = projects.company_id
        WHERE projects.id = work_orders.project_id
        AND company_members.user_id = auth.uid()
        AND company_members.status = 'Active'
        AND (company_members.roles ?| ARRAY['admin', 'manager', 'superadmin'])
    )
);

-- 2. system_logs
DROP POLICY IF EXISTS "SuperAdmins can view all system logs" ON system_logs;
CREATE POLICY "SuperAdmins can view all system logs"
ON system_logs
FOR SELECT
TO public
USING (
    EXISTS (
        SELECT 1 FROM company_members
        WHERE company_members.user_id = auth.uid()
        AND company_members.roles ? 'superadmin'
    )
);

DROP POLICY IF EXISTS "SuperAdmins can update system logs" ON system_logs;
CREATE POLICY "SuperAdmins can update system logs"
ON system_logs
FOR UPDATE
TO public
USING (
    EXISTS (
        SELECT 1 FROM company_members
        WHERE company_members.user_id = auth.uid()
        AND company_members.roles ? 'superadmin'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM company_members
        WHERE company_members.user_id = auth.uid()
        AND company_members.roles ? 'superadmin'
    )
);
