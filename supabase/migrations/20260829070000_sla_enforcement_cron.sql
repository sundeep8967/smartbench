-- Migration: 20260829070000_sla_enforcement_cron.sql
-- Description: Sets up pg_cron and pg_net on Supabase to trigger /api/cron/sla-enforcement every 5 minutes.

-- 1. Enable required extensions for scheduled database HTTP webhooks
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- 2. Create the cron job in pg_cron (runs every 5 minutes)
-- Note: Replace APP_URL and VERCEL_CRON_SECRET with actual values or use the vault/system_settings
DO $$
BEGIN
    -- Unschedule existing job if present
    PERFORM cron.unschedule('sla-enforcement-job')
    WHERE EXISTS (
        SELECT 1 FROM cron.job WHERE jobname = 'sla-enforcement-job'
    );

    -- Schedule new job: Every 5 minutes
    PERFORM cron.schedule(
        'sla-enforcement-job',
        '*/5 * * * *',
        $cron$
        SELECT net.http_get(
            url := 'https://smart-bench-git-sandbox-dev-smartbench.vercel.app/api/cron/sla-enforcement',
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer my-super-secret-cron-password'
            )
        );
        $cron$
    );
END $$;
