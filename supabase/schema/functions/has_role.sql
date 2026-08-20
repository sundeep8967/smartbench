CREATE OR REPLACE FUNCTION public.has_role(required_roles text[], check_company_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.company_members cm
        CROSS JOIN LATERAL jsonb_array_elements_text(cm.roles) AS r
        WHERE cm.user_id = auth.uid()
        AND cm.status = 'Active'
        AND (check_company_id IS NULL OR cm.company_id = check_company_id)
        AND LOWER(r) IN (SELECT LOWER(x) FROM unnest(required_roles) x)
    );
END;$function$
;
