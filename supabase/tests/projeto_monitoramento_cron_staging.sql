-- Staging-only monitoring scheduler must not grant execution to clients.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(5);

SELECT ok(
  to_regprocedure('public.projeto_monitoramento_cron_disparar()') IS NOT NULL,
  'monitoring dispatch wrapper exists'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.projeto_monitoramento_cron_disparar()', 'EXECUTE'),
  'anon cannot invoke staging monitoring dispatch'
);
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.projeto_monitoramento_cron_disparar()', 'EXECUTE'),
  'authenticated users cannot invoke staging monitoring dispatch'
);
SELECT ok(
  NOT has_function_privilege('service_role', 'public.projeto_monitoramento_cron_disparar()', 'EXECUTE'),
  'service role cannot invoke staging monitoring dispatch outside cron'
);
SELECT lives_ok(
  'SELECT public.projeto_monitoramento_cron_disparar()',
  'dispatch is inert on local/non-staging projects'
);
SELECT * FROM finish();
ROLLBACK;
