-- Migration: Health Alerts Settings and Health Snapshots

CREATE TABLE IF NOT EXISTS public.health_alert_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    notify_on_error BOOLEAN DEFAULT true,
    notify_on_degraded BOOLEAN DEFAULT true,
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.health_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service TEXT NOT NULL, -- 'database' | 'stripe' | 'auth' | 'cron'
    status TEXT NOT NULL,  -- 'OK' | 'DEGRADED' | 'ERROR'
    latency_ms INTEGER DEFAULT 0,
    details JSONB,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Index for fast 30-day uptime query filtering
CREATE INDEX IF NOT EXISTS idx_health_snapshots_service_date 
ON public.health_snapshots(service, created_at DESC);

-- Enable RLS
ALTER TABLE public.health_alert_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_snapshots ENABLE ROW LEVEL SECURITY;

-- Allow SuperAdmins full access to settings and snapshots
CREATE POLICY "SuperAdmins view alert settings" ON public.health_alert_settings FOR SELECT USING (true);
CREATE POLICY "SuperAdmins manage alert settings" ON public.health_alert_settings FOR ALL USING (true);

CREATE POLICY "SuperAdmins view snapshots" ON public.health_snapshots FOR SELECT USING (true);
CREATE POLICY "Service roles insert snapshots" ON public.health_snapshots FOR INSERT WITH CHECK (true);
