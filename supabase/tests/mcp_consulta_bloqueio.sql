-- pgTAP: "Sem acesso" do conector só muda pela própria pessoa, na Pilar, e sobrevive à reconexão.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(5);

SELECT ok(NOT has_table_privilege('authenticated', 'seguranca.mcp_consulta_bloqueios', 'SELECT'),
  'a tabela não é lida direto');
SELECT ok(NOT has_function_privilege('anon', 'public.mcp_consulta_bloqueios(uuid)', 'EXECUTE'), 'anon não lê');
SELECT ok(NOT has_function_privilege('anon', 'public.mcp_consulta_bloquear(uuid,text[],boolean)', 'EXECUTE'),
  'anon não muda');
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","client_id":"00000000-0000-0000-0000-000000000002"}', true);
SELECT throws_ok(
  $$SELECT public.mcp_consulta_bloquear('00000000-0000-0000-0000-000000000002', ARRAY['leads'], false)$$,
  '42501', NULL, 'o app conectado não muda o próprio acesso');
SELECT throws_ok(
  $$SELECT public.mcp_consulta_bloqueios('00000000-0000-0000-0000-000000000003')$$,
  '42501', NULL, 'o app conectado não lê o bloqueio de outro app');

SELECT * FROM finish();
ROLLBACK;
