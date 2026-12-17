-- SPEC 151: consentimento financeiro específico, sessão ativa e revogação.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(19);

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

SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),false,'OAuth por si só não concede escrita');
SELECT throws_ok($$SELECT public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000022',true)$$,'42501',NULL,'não habilita app sem consentimento');
SELECT is(public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',true),true,'sessão humana habilita preparação');
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),true,'UI vê opt-in ativo');
SELECT throws_ok($$SELECT * FROM seguranca.mcp_financeiro_grants$$,'42501',NULL,'tabela privada sem acesso direto');

SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000042","client_id":"15200000-0000-4000-8000-000000000021","role":"authenticated"}',true);
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),true,'cliente e sessão correspondem ao grant');
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000022'),false,'cliente não consulta grant de outro app');
SELECT throws_ok($$SELECT public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',true)$$,'42501',NULL,'cliente externo não se autoriza');

SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000012","session_id":"15200000-0000-4000-8000-000000000043","role":"authenticated"}',true);
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),false,'usuário de outra empresa não herda grant');

RESET ROLE;
SET LOCAL session_replication_role = 'replica';
UPDATE public.profiles SET financeiro_delegado=false WHERE id='15200000-0000-4000-8000-000000000011';
SET LOCAL session_replication_role = 'origin';
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000042","client_id":"15200000-0000-4000-8000-000000000021","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),false,'perda de financeiro é imediata');

RESET ROLE;
SET LOCAL session_replication_role = 'replica';
UPDATE public.profiles SET financeiro_delegado=true WHERE id='15200000-0000-4000-8000-000000000011';
UPDATE public.empresas SET leitura_desde=now() WHERE id='15200000-0000-4000-8000-000000000001';
SET LOCAL session_replication_role = 'origin';
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),false,'empresa em modo leitura não prepara');

RESET ROLE;
SET LOCAL session_replication_role = 'replica';
UPDATE public.empresas SET leitura_desde=NULL WHERE id='15200000-0000-4000-8000-000000000001';
UPDATE auth.oauth_consents SET revoked_at=clock_timestamp() WHERE id='15200000-0000-4000-8000-000000000031';
SET LOCAL session_replication_role = 'origin';
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),false,'revogação OAuth invalida JWT ainda válido');

RESET ROLE;
SET LOCAL session_replication_role = 'replica';
UPDATE auth.oauth_consents SET revoked_at=NULL, granted_at=clock_timestamp() WHERE id='15200000-0000-4000-8000-000000000031';
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at)
VALUES ('15200000-0000-4000-8000-000000000044','15200000-0000-4000-8000-000000000011','15200000-0000-4000-8000-000000000021',clock_timestamp(),clock_timestamp());
SET LOCAL session_replication_role = 'origin';
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),false,'reconectar não restaura opt-in anterior');
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000041","role":"authenticated"}',true);
SELECT is(public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',true),true,'novo opt-in explícito');
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000042","client_id":"15200000-0000-4000-8000-000000000021","role":"authenticated"}',true);
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),false,'sessão anterior ao consentimento não revive');
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000044","client_id":"15200000-0000-4000-8000-000000000021","role":"authenticated"}',true);
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),true,'nova sessão autorizada explicitamente');
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000041","role":"authenticated"}',true);
SELECT is(public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',false),false,'revogação granular pelo usuário');
SELECT is(public.mcp_financeiro_permissao('15200000-0000-4000-8000-000000000021'),false,'revogação local impede acesso');

RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000009999","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',true)$$,'42501',NULL,'sessão humana inexistente é recusada');
SELECT * FROM finish();
ROLLBACK;
