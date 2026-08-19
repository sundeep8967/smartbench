CREATE OR REPLACE FUNCTION public.get_company_analytics_kpis(p_company_id uuid, p_weeks integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_since timestamptz; v_total_revenue numeric := 0; v_total_spend numeric := 0;
  v_total_service_fees numeric := 0; v_total_hours numeric := 0;
  v_active_bookings int := 0; v_total_bookings int := 0;
  v_pending_verifications int := 0; v_chart_data jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = p_company_id AND user_id = auth.uid() AND status = 'Active') THEN
    RAISE EXCEPTION 'Unauthorized to view analytics for this company';
  END IF;
  v_since := CURRENT_DATE - (p_weeks * 7);
  SELECT COUNT(*) INTO v_total_bookings FROM public.bookings WHERE lender_company_id = p_company_id OR borrower_company_id = p_company_id;
  SELECT COALESCE(SUM(worker_payout_amount), 0) / 100.0, COALESCE(SUM(service_fee_amount), 0) / 100.0 INTO v_total_revenue, v_total_service_fees FROM public.bookings WHERE lender_company_id = p_company_id;
  SELECT COALESCE(SUM(total_amount), 0) / 100.0 INTO v_total_spend FROM public.bookings WHERE borrower_company_id = p_company_id;
  SELECT COUNT(*) INTO v_active_bookings FROM public.bookings WHERE (lender_company_id = p_company_id OR borrower_company_id = p_company_id) AND status IN ('Confirmed', 'Active');
  SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (clock_out - clock_in))/3600.0 - (COALESCE(total_break_minutes, 0)/60.0)), 0) INTO v_total_hours FROM public.time_entries WHERE company_id = p_company_id AND status IN ('Verified', 'Auto-Approved');
  SELECT COUNT(*) INTO v_pending_verifications FROM public.time_entries WHERE company_id = p_company_id AND status = 'Pending' AND is_draft = false;
  WITH weeks AS (SELECT generate_series(date_trunc('week', v_since), date_trunc('week', CURRENT_DATE), '1 week'::interval) AS week_start),
  booking_stats AS (SELECT date_trunc('week', created_at) AS week_start, COUNT(*) AS bookings_count, SUM(CASE WHEN lender_company_id = p_company_id THEN COALESCE(worker_payout_amount, 0) ELSE 0 END) / 100.0 AS revenue, SUM(CASE WHEN borrower_company_id = p_company_id THEN COALESCE(total_amount, 0) ELSE 0 END) / 100.0 AS spend FROM public.bookings WHERE (lender_company_id = p_company_id OR borrower_company_id = p_company_id) AND created_at >= date_trunc('week', v_since) GROUP BY 1),
  time_stats AS (SELECT date_trunc('week', clock_in) AS week_start, SUM(EXTRACT(EPOCH FROM (clock_out - clock_in))/3600.0 - (COALESCE(total_break_minutes, 0)/60.0)) AS hours FROM public.time_entries WHERE company_id = p_company_id AND clock_in >= date_trunc('week', v_since) AND status IN ('Verified', 'Auto-Approved') GROUP BY 1)
  SELECT jsonb_agg(jsonb_build_object('weekLabel', to_char(w.week_start, 'Mon FMDD'), 'revenue', COALESCE(b.revenue, 0), 'spend', COALESCE(b.spend, 0), 'bookings', COALESCE(b.bookings_count, 0), 'hours', COALESCE(t.hours, 0)) ORDER BY w.week_start ASC) INTO v_chart_data FROM weeks w LEFT JOIN booking_stats b ON w.week_start = b.week_start LEFT JOIN time_stats t ON w.week_start = t.week_start;
  RETURN jsonb_build_object('kpis', jsonb_build_object('activeBookings', v_active_bookings, 'pendingVerifications', v_pending_verifications, 'totalHours', v_total_hours, 'totalRevenue', v_total_revenue, 'totalSpend', v_total_spend, 'totalServiceFees', v_total_service_fees, 'totalBookings', v_total_bookings), 'chartData', COALESCE(v_chart_data, '[]'::jsonb));
END;$function$
;
