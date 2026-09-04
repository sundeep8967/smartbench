-- Migration: 20260830010000_migrate_vercel_crons.sql
-- Description: Migrates legacy Vercel crons (from vercel.json) into Supabase pg_cron to comply with Vercel Hobby plan limitations and SmartBench architectural rules.

-- Ensure required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $$
BEGIN
    -- 1. Unschedule any existing jobs with these names
    PERFORM cron.unschedule('cron-saved-searches') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron-saved-searches');
    PERFORM cron.unschedule('cron-auto-approve-timesheets') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron-auto-approve-timesheets');
    PERFORM cron.unschedule('cron-notifications') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron-notifications');
    PERFORM cron.unschedule('cron-wednesday-payments') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron-wednesday-payments');
    PERFORM cron.unschedule('cron-insurance-monitor') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron-insurance-monitor');

    -- 2. Schedule Saved Searches (0 5 * * *)
    PERFORM cron.schedule(
        'cron-saved-searches',
        '0 5 * * *',
        $cron$
        SELECT net.http_get(
            url := 'https://smart-bench-git-sandbox-dev-smartbench.vercel.app/api/cron/saved-searches',
            headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer my-super-secret-cron-password')
        );
        $cron$
    );

    -- 3. Schedule Auto-Approve Timesheets (0 4 * * *)
    PERFORM cron.schedule(
        'cron-auto-approve-timesheets',
        '0 4 * * *',
        $cron$
        SELECT net.http_get(
            url := 'https://smart-bench-git-sandbox-dev-smartbench.vercel.app/api/cron/auto-approve-timesheets',
            headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer my-super-secret-cron-password')
        );
        $cron$
    );

    -- 4. Schedule Notifications (0 3 * * *)
    PERFORM cron.schedule(
        'cron-notifications',
        '0 3 * * *',
        $cron$
        SELECT net.http_get(
            url := 'https://smart-bench-git-sandbox-dev-smartbench.vercel.app/api/cron/notifications',
            headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer my-super-secret-cron-password')
        );
        $cron$
    );

    -- 5. Schedule Wednesday Payments (0 8 * * 3)
    PERFORM cron.schedule(
        'cron-wednesday-payments',
        '0 8 * * 3',
        $cron$
        SELECT net.http_get(
            url := 'https://smart-bench-git-sandbox-dev-smartbench.vercel.app/api/cron/wednesday-payments',
            headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer my-super-secret-cron-password')
        );
        $cron$
    );

    -- 6. Schedule Insurance Monitor (0 0 * * *)
    PERFORM cron.schedule(
        'cron-insurance-monitor',
        '0 0 * * *',
        $cron$
        SELECT net.http_get(
            url := 'https://smart-bench-git-sandbox-dev-smartbench.vercel.app/api/cron/insurance-monitor',
            headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer my-super-secret-cron-password')
        );
        $cron$
    );
END $$;
