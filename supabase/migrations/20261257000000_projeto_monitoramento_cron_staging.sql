-- Staging-only: schedule metadata-only monitoring in 15-minute intervals.
-- This migration is safe if later promoted: it neither schedules nor invokes the
-- worker outside the exact Pilar staging project. Production remains untouched.
-- The worker itself also requires PROJETO_MONITORAMENTO_ENABLED=true and each
-- folder's explicit human opt-in; this migration does not enable either one.

CREATE FUNCTION public.projeto_monitoramento_cron_disparar()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $body$
DECLARE
  v_url text := public._cron_secret('app_supabase_url');
  v_key text;
BEGIN
  -- Defense in depth: this cron is never allowed to dispatch outside staging.
  IF v_url IS DISTINCT FROM 'https://rizaklgstyfrwgmdsldf.supabase.co' THEN
    RETURN;
  END IF;

  -- Avoid waking the worker without active human consent.
  IF NOT EXISTS (
    SELECT 1 FROM seguranca.projeto_monitoramentos m
    WHERE m.revogado_em IS NULL
  ) THEN
    RETURN;
  END IF;

  v_key := public._cron_secret('app_cron_secret');
  IF v_key IS NULL OR length(v_key) = 0 THEN
    RAISE NOTICE 'projeto_monitoramento_cron_disparar: cron credential unavailable';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := v_url || '/functions/v1/projeto-monitoramento-cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
END;
$body$;

REVOKE ALL ON FUNCTION public.projeto_monitoramento_cron_disparar()
  FROM PUBLIC, anon, authenticated, service_role;

DO $schedule$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron unavailable: monitoring not scheduled (local development)';
    RETURN;
  END IF;
  IF public._cron_secret('app_supabase_url') IS DISTINCT FROM 'https://rizaklgstyfrwgmdsldf.supabase.co' THEN
    -- Never create this schedule in production, including after promotion.
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'projeto-monitoramento-stage') THEN
    PERFORM cron.unschedule('projeto-monitoramento-stage');
  END IF;
  PERFORM cron.schedule(
    'projeto-monitoramento-stage',
    '*/15 * * * *',
    'SELECT public.projeto_monitoramento_cron_disparar();'
  );
END;
$schedule$;
