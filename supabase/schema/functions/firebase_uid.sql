CREATE OR REPLACE FUNCTION public.firebase_uid()
 RETURNS text
 LANGUAGE sql
AS $function$
  SELECT COALESCE(
    current_setting('request.jwt.claims', true)::json->>'sub',
    current_setting('request.jwt.claims', true)::json->>'firebase_uid'
  );
$function$
;
