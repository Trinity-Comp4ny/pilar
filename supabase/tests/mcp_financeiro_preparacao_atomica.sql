-- SPEC 151: autorização e preparação no mesmo commit, sem escrita externa.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(14);
SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas (id,nome,owner_id,onboarding_completed,features) VALUES
 ('15200000-0000-4000-8000-000000000001','MCP Grant A',NULL,TRUE,'{"financeiro":true}'),
 ('15200000-0000-4000-8000-000000000002','MCP Grant B',NULL,TRUE,'{"financeiro":true}');
INSERT INTO auth.users (id,email,raw_user_meta_data,aud,role) VALUES
 ('15200000-0000-4000-8000-000000000011','grant-a@example.invalid','{}','authenticated','authenticated'),
 ('15200000-0000-4000-8000-000000000012','grant-b@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles (id,empresa_id,first_name,last_name,email,role,onboarding_completed,financeiro_delegado) VALUES
 ('15200000-0000-4000-8000-000000000011','15200000-0000-4000-8000-000000000001','MCP','A','grant-a@example.invalid','user',TRUE,TRUE),
 ('15200000-0000-4000-8000-000000000012','15200000-0000-4000-8000-000000000002','MCP','B','grant-b@example.invalid','admin',TRUE,FALSE);
INSERT INTO auth.oauth_clients (id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('15200000-0000-4000-8000-000000000021','dynamic','https://example.invalid/callback','authorization_code,refresh_token','public','none'),
 ('15200000-0000-4000-8000-000000000022','dynamic','https://example.invalid/other','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents (id,user_id,client_id,scopes,granted_at) VALUES
 ('15200000-0000-4000-8000-000000000031','15200000-0000-4000-8000-000000000011','15200000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions (id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('15200000-0000-4000-8000-000000000041','15200000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('15200000-0000-4000-8000-000000000042','15200000-0000-4000-8000-000000000011','15200000-0000-4000-8000-000000000021',now(),now()),
 ('15200000-0000-4000-8000-000000000043','15200000-0000-4000-8000-000000000012',NULL,now(),now());
SET LOCAL session_replication_role = 'origin';


CREATE FUNCTION pg_temp.mcp_payload(p_chave text DEFAULT repeat('a',64)) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object(
 'empresa_id','15200000-0000-4000-8000-000000000001','created_by','15200000-0000-4000-8000-000000000011',
 'agent_type','mcp_lancamento_financeiro','status','pending_review','entity_type','receita',
 'idempotency_key','mcp-financeiro:'||p_chave,
 'input',jsonb_build_object('origem','mcp','client_id','15200000-0000-4000-8000-000000000021','fingerprint',repeat('b',64)),
 'result',jsonb_build_object('tipo','receita','descricao','Receita atomica','valor_centavos',12500,'data_vencimento','2026-12-17'));
$$;
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_financeiro_preparar(pg_temp.mcp_payload(),'15200000-0000-4000-8000-000000000042')$$,'42501',NULL,'sessão humana não tem acesso à RPC service-only');
SELECT is(public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',true),true,'opt-in humano');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT public.mcp_financeiro_preparar(pg_temp.mcp_payload(),'15200000-0000-4000-8000-000000000041')$$,'42501',NULL,'sessão humana não pode originar pedido MCP');
SELECT throws_ok($$SELECT public.mcp_financeiro_preparar(pg_temp.mcp_payload()||'{"empresa_id":"15200000-0000-4000-8000-000000000002"}'::jsonb,'15200000-0000-4000-8000-000000000042')$$,'42501',NULL,'empresa diferente não herda grant');
SELECT is(public.mcp_financeiro_preparar(pg_temp.mcp_payload(),'15200000-0000-4000-8000-000000000042')->>'status','pending_review','RPC prepara rascunho pendente');
SELECT is(public.mcp_financeiro_preparar(pg_temp.mcp_payload(),'15200000-0000-4000-8000-000000000042')->>'id',
 public.mcp_financeiro_preparar(pg_temp.mcp_payload(),'15200000-0000-4000-8000-000000000042')->>'id','retry devolve mesmo id');
SELECT is(public.mcp_financeiro_preparar(pg_temp.mcp_payload(),'15200000-0000-4000-8000-000000000042')->'input'->>'session_id','15200000-0000-4000-8000-000000000042','metadado de origem verificado');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.agent_runs WHERE empresa_id='15200000-0000-4000-8000-000000000001'),1,'retry não duplica run');
SELECT is((SELECT count(*)::int FROM public.receitas WHERE empresa_id='15200000-0000-4000-8000-000000000001'),0,'preparação não cria lançamento financeiro');
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',false),false,'revogar opt-in');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT public.mcp_financeiro_preparar(pg_temp.mcp_payload(),'15200000-0000-4000-8000-000000000042')$$,'42501',NULL,'retry após revogação não acessa registro');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',true),true,'habilitar novamente exige nova autorização');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT public.mcp_financeiro_preparar(pg_temp.mcp_payload(),'15200000-0000-4000-8000-000000000042')$$,'42501',NULL,'chave antiga não revive grant antigo');
SELECT is(public.mcp_financeiro_preparar(pg_temp.mcp_payload(repeat('c',64)),'15200000-0000-4000-8000-000000000042')->>'status','pending_review','nova chave após opt-in é aceita');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
