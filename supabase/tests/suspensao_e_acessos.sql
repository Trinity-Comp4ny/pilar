-- pgTAP: empresa suspensa não lê nem grava, conta desativada perde o papel, e o
-- status e o login externo deixam de ser acessíveis direto pela API.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(15);

SET LOCAL session_replication_role = 'replica';

INSERT INTO public.empresas (id, nome, onboarding_completed)
VALUES ('5a000000-0000-0000-0000-0000000000a0', 'Empresa Suspensão', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role)
VALUES ('5a000000-0000-0000-0000-00000000a001', 'admin@suspensao.test', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed)
VALUES ('5a000000-0000-0000-0000-00000000a001', '5a000000-0000-0000-0000-0000000000a0', 'Admin', 'S',
        'admin@suspensao.test', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, empresa_id = EXCLUDED.empresa_id, desativado_em = NULL;

SET LOCAL session_replication_role = 'origin';

CREATE OR REPLACE FUNCTION test_set_auth(p_user_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_user_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  PERFORM set_config('role', 'authenticated', true);
END; $$;

SELECT ok(NOT has_function_privilege('authenticated', 'public.portal_login(text,text)', 'EXECUTE'),
  'usuário não chama portal_login direto');
SELECT ok(NOT has_function_privilege('anon', 'public.campo_login(text,text)', 'EXECUTE'),
  'visitante não chama campo_login direto');
SELECT ok(NOT has_function_privilege('authenticated', 'public.segredo_do_conector()', 'EXECUTE'),
  'usuário não lê o segredo do conector');

CREATE OR REPLACE FUNCTION test_detalhe_da_recusa()
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_detalhe text;
BEGIN
  PERFORM seguranca.pre_request_app_externo();
  RETURN NULL;
EXCEPTION WHEN SQLSTATE 'PGRST' THEN
  GET STACKED DIAGNOSTICS v_detalhe = PG_EXCEPTION_DETAIL;
  RETURN v_detalhe::jsonb;
END; $$;

SELECT test_set_auth('5a000000-0000-0000-0000-00000000a001');
SELECT throws_ok(
  $$UPDATE public.empresas SET status = 'suspended' WHERE id = '5a000000-0000-0000-0000-0000000000a0'$$,
  '42501', NULL, 'admin da empresa não muda o status');
SELECT is(public.get_user_empresa_id(), '5a000000-0000-0000-0000-0000000000a0'::uuid, 'empresa ativa resolve');

RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);
UPDATE public.empresas SET status = 'suspended' WHERE id = '5a000000-0000-0000-0000-0000000000a0';

SELECT test_set_auth('5a000000-0000-0000-0000-00000000a001');
SELECT is(public.get_user_empresa_id(), NULL::uuid, 'empresa suspensa não resolve');
SELECT is((SELECT count(*) FROM public.profiles WHERE id = auth.uid()), 1::bigint, 'ainda lê o próprio perfil');
SELECT is((SELECT status::text FROM public.empresas WHERE id = '5a000000-0000-0000-0000-0000000000a0'), 'suspended',
  'ainda lê o status da própria empresa');
SELECT set_config('request.method', 'GET', true);
SELECT set_config('request.path', '/rpc/get_resumo_semanal', true);
SELECT throws_ok($$SELECT seguranca.pre_request_app_externo()$$, 'PGRST', NULL, 'RPC é recusada quando suspensa');
SELECT is(test_detalhe_da_recusa(), '{"status": 403, "headers": {}}'::jsonb,
  'recusa traz status e headers, senão o PostgREST responde 500');
SELECT set_config('request.path', '/profiles', true);
SELECT lives_ok($$SELECT seguranca.pre_request_app_externo()$$, 'leitura do perfil passa quando suspensa');

RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);
UPDATE public.empresas SET status = 'active' WHERE id = '5a000000-0000-0000-0000-0000000000a0';
UPDATE public.profiles SET desativado_em = now() WHERE id = '5a000000-0000-0000-0000-00000000a001';

SELECT test_set_auth('5a000000-0000-0000-0000-00000000a001');
SELECT is(public.has_role('admin'), false, 'desativado não tem papel');
SELECT is(public.is_company_admin(), false, 'desativado não é admin');
SELECT is(public.can_view_financeiro(), false, 'desativado não vê financeiro');
SELECT is(public.current_effective_role(), 'desativado', 'papel efetivo nunca é nulo para desativado');

SELECT * FROM finish();
ROLLBACK;
