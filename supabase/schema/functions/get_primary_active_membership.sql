CREATE OR REPLACE FUNCTION public.get_primary_active_membership(p_user_id uuid)
 RETURNS TABLE(company_id uuid, roles jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  -- Return admin/owner company first; fall back to first active membership
  (
    SELECT cm.company_id, cm.roles
    FROM company_members cm
    WHERE cm.user_id = p_user_id
      AND cm.status = 'Active'
      AND cm.roles ?| ARRAY['admin', 'superadmin', 'manager', 'supervisor']
    ORDER BY cm.created_at ASC
    LIMIT 1
  )
  UNION ALL
  (
    SELECT cm.company_id, cm.roles
    FROM company_members cm
    WHERE cm.user_id = p_user_id
      AND cm.status = 'Active'
      AND NOT (cm.roles ?| ARRAY['admin', 'superadmin', 'manager', 'supervisor'])
    ORDER BY cm.created_at ASC
    LIMIT 1
  )
  LIMIT 1;
$function$
;
