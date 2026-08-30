-- Migration: 20260830000000_fallback_insurance_cron.sql
-- Description: Sets up pg_cron on Supabase to trigger /api/cron/fallback-insurance-deadline every 5 minutes.

-- 1. Ensure required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- 2. Create the cron job in pg_cron (runs every 5 minutes)
DO $$
BEGIN
    -- Unschedule existing job if present
    PERFORM cron.unschedule('fallback-insurance-deadline-job')
    WHERE EXISTS (
        SELECT 1 FROM cron.job WHERE jobname = 'fallback-insurance-deadline-job'
    );

    -- Schedule new job: Every 5 minutes
    PERFORM cron.schedule(
        'fallback-insurance-deadline-job',
        '*/5 * * * *',
        $cron$
        SELECT net.http_get(
            url := 'https://smart-bench-git-sandbox-dev-smartbench.vercel.app/api/cron/fallback-insurance-deadline',
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer my-super-secret-cron-password'
            )
        );
        $cron$
    );
END $$;
