CREATE OR REPLACE FUNCTION public.get_lender_company_metrics(company_ids uuid[])
 RETURNS TABLE(company_id uuid, fulfillment_score numeric, total_bookings bigint, reliable_partner boolean)
 LANGUAGE plpgsql
AS $function$
BEGIN
    RETURN QUERY SELECT b.lender_company_id AS company_id,
        CASE WHEN COUNT(*) < 5 THEN NULL ELSE ROUND((1.0 - COUNT(*) FILTER (WHERE b.status = 'Cancelled' AND EXISTS (SELECT 1 FROM company_members cm WHERE cm.user_id = b.cancelled_by AND cm.company_id = b.lender_company_id AND cm.status = 'Active'))::NUMERIC / NULLIF(COUNT(*), 0)::NUMERIC) * 100, 1) END AS fulfillment_score,
        COUNT(*) AS total_bookings,
        CASE WHEN COUNT(*) < 5 THEN FALSE ELSE ((1.0 - COUNT(*) FILTER (WHERE b.status = 'Cancelled' AND EXISTS (SELECT 1 FROM company_members cm WHERE cm.user_id = b.cancelled_by AND cm.company_id = b.lender_company_id AND cm.status = 'Active'))::NUMERIC / NULLIF(COUNT(*), 0)::NUMERIC) * 100) > 95 END AS reliable_partner
    FROM bookings b WHERE b.lender_company_id = ANY(company_ids) AND b.status IN ('Confirmed', 'Active', 'Completed', 'Cancelled') GROUP BY b.lender_company_id;
END;$function$
;
