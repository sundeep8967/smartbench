CREATE OR REPLACE FUNCTION public.get_company_top_workers(p_company_id uuid, p_weeks integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE v_since timestamptz; v_result jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = p_company_id AND user_id = auth.uid() AND status = 'Active') THEN
    RAISE EXCEPTION 'Unauthorized to view analytics for this company';
  END IF;
  v_since := CURRENT_DATE - (p_weeks * 7);
  SELECT jsonb_agg(jsonb_build_object('name', u.full_name, 'avatar_url', u.avatar_url, 'hours', agg.total_hours, 'payout', agg.total_payout)) INTO v_result
  FROM (SELECT user_id, SUM(EXTRACT(EPOCH FROM (clock_out - clock_in))/3600.0 - (COALESCE(total_break_minutes, 0)/60.0)) AS total_hours, SUM(COALESCE(payout_amount, 0)) / 100.0 AS total_payout FROM public.time_entries WHERE company_id = p_company_id AND clock_in >= v_since AND status IN ('Verified', 'Auto-Approved') GROUP BY user_id ORDER BY total_hours DESC LIMIT 5) agg JOIN public.users u ON agg.user_id = u.id;
  RETURN COALESCE(v_result, '[]'::jsonb);
END;$function$
;
