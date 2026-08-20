CREATE OR REPLACE FUNCTION public.get_my_company_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  SELECT cm.company_id FROM public.company_members cm 
  WHERE cm.user_id = auth.uid() AND cm.status = 'Active';
$function$
;
