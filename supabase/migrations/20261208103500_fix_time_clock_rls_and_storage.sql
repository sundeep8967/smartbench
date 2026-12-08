-- Fix RLS policies for timesheet_events and timesheet_versions, and provision time-clock-photos bucket

-- 1. timesheet_events RLS policies
DROP POLICY IF EXISTS "timesheet_events_select_own_or_company" ON public.timesheet_events;
CREATE POLICY "timesheet_events_select_own_or_company"
ON public.timesheet_events FOR SELECT
TO authenticated
USING (
    worker_id = auth.uid()
    OR actor_user_id = auth.uid()
    OR EXISTS (
        SELECT 1 FROM public.bookings b
        JOIN public.company_members cm ON cm.company_id IN (b.borrower_company_id, b.lender_company_id)
        WHERE b.id = timesheet_events.booking_id
          AND cm.user_id = auth.uid()
          AND cm.status = 'Active'
    )
);

DROP POLICY IF EXISTS "timesheet_events_insert_authenticated" ON public.timesheet_events;
CREATE POLICY "timesheet_events_insert_authenticated"
ON public.timesheet_events FOR INSERT
TO authenticated
WITH CHECK (
    actor_user_id = auth.uid()
);

-- 2. timesheet_versions RLS policies
DROP POLICY IF EXISTS "timesheet_versions_select_own_or_company" ON public.timesheet_versions;
CREATE POLICY "timesheet_versions_select_own_or_company"
ON public.timesheet_versions FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.time_entries te
        LEFT JOIN public.bookings b ON b.id = te.booking_id
        WHERE te.id = timesheet_versions.time_entry_id
          AND (
              te.user_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.company_members cm
                  WHERE cm.user_id = auth.uid()
                    AND cm.status = 'Active'
                    AND cm.company_id IN (te.company_id, b.borrower_company_id, b.lender_company_id)
              )
          )
    )
);

-- 3. Provision time-clock-photos storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('time-clock-photos', 'time-clock-photos', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "time_clock_photos_insert_auth" ON storage.objects;
CREATE POLICY "time_clock_photos_insert_auth"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'time-clock-photos');

DROP POLICY IF EXISTS "time_clock_photos_select_auth" ON storage.objects;
CREATE POLICY "time_clock_photos_select_auth"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'time-clock-photos');
