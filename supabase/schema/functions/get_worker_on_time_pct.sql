CREATE OR REPLACE FUNCTION public.get_worker_on_time_pct(worker_ids uuid[])
 RETURNS TABLE(worker_id uuid, on_time_pct numeric, total_shifts bigint, on_time_shifts bigint)
 LANGUAGE plpgsql
AS $function$
BEGIN
    RETURN QUERY EXECUTE $q$ SELECT tl.worker_id, CASE WHEN COUNT(*) = 0 THEN NULL ELSE ROUND((COUNT(*) FILTER (WHERE tl.clock_in_time <= (b.start_time + INTERVAL '5 minutes'))::NUMERIC / COUNT(*)::NUMERIC) * 100, 1) END AS on_time_pct, COUNT(*) AS total_shifts, COUNT(*) FILTER (WHERE tl.clock_in_time <= (b.start_time + INTERVAL '5 minutes')) AS on_time_shifts FROM time_log tl JOIN bookings b ON b.id = tl.booking_id WHERE tl.worker_id = ANY($1) AND tl.status IN ('Verified', 'Pending_Verification') GROUP BY tl.worker_id $q$ USING worker_ids;
EXCEPTION WHEN undefined_table THEN RETURN;
END;$function$
;
