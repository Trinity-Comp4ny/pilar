-- SPEC 151: aprovação transacional e isolamento dos pedidos.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(16);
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


SET LOCAL session_replication_role='replica';
INSERT INTO public.agent_runs(id,empresa_id,created_by,agent_type,status,entity_type,input,result)
SELECT ('15200000-0000-4000-8000-00000000005' || n)::uuid,
 '15200000-0000-4000-8000-000000000001','15200000-0000-4000-8000-000000000011',
 'mcp_lancamento_financeiro','pending_review',
 CASE WHEN n=2 THEN 'despesa' ELSE 'receita' END,
 '{"origem":"mcp","client_id":"15200000-0000-4000-8000-000000000021"}'::jsonb,
 CASE
 WHEN n=2 THEN '{"tipo":"despesa","descricao":"Despesa revisão MCP","valor_centavos":12345,"data_vencimento":"2026-12-17"}'::jsonb
 WHEN n=3 THEN '{"tipo":"receita","descricao":"Pedido rejeitado","valor_centavos":2300,"data_vencimento":"2026-12-17"}'::jsonb
 WHEN n=4 THEN '{"tipo":"receita","descricao":"Pagamento inválido","valor_centavos":12345,"data_vencimento":"2026-12-17","status":"Recebido"}'::jsonb
 ELSE '{"tipo":"receita","descricao":"Receita revisão MCP","valor_centavos":12345,"data_vencimento":"2026-12-17"}'::jsonb END
FROM generate_series(1,5) n;
SET LOCAL session_replication_role='origin';

SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000051',true)$$,'42501',NULL,'sem opt-in não aprova');
SELECT is(public.mcp_financeiro_definir_permissao('15200000-0000-4000-8000-000000000021',true),true,'opt-in humano');
RESET ROLE;
UPDATE public.agent_runs r SET input=r.input || jsonb_build_object('session_id','15200000-0000-4000-8000-000000000042','consent_id',g.consent_id,'grant_habilitado_em',g.habilitado_em)
FROM seguranca.mcp_financeiro_grants g
WHERE r.empresa_id=g.empresa_id AND r.created_by=g.usuario_id AND r.agent_type='mcp_lancamento_financeiro';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000042","client_id":"15200000-0000-4000-8000-000000000021","role":"authenticated"}',true);
SELECT throws_ok($$SELECT public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000051',true)$$,'42501',NULL,'app externo não aprova');
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000012","session_id":"15200000-0000-4000-8000-000000000043","role":"authenticated"}',true);
SELECT throws_ok($$SELECT public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000051',true)$$,'42501',NULL,'outro escritório não aprova');
SELECT set_config('request.jwt.claims','{"sub":"15200000-0000-4000-8000-000000000011","session_id":"15200000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SELECT is(public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000051',true)->>'status','executed','receita aprovada');
SELECT is(public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000051',true)->>'status','executed','retry devolve execução existente');
SELECT throws_ok($$SELECT public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000055',true)$$,'P0001','Possível lançamento duplicado. Confira no Financeiro.','duplicidade com chave diferente bloqueada');
SELECT is(public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000052',true)->>'status','executed','despesa aprovada');
SELECT is(public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000053',false)->>'status','rejected','rejeição não cria lançamento');
SELECT throws_ok($$SELECT public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000053',true)$$,'P0001',NULL,'rejeitado não pode ser aprovado');
SELECT throws_ok($$SELECT public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000054',true)$$,'P0001','Campos não permitidos na solicitação','não permite baixa ou status injetado');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.receitas WHERE empresa_id='15200000-0000-4000-8000-000000000001'),1,'apenas uma receita criada');
SELECT is((SELECT count(*)::int FROM public.despesas WHERE empresa_id='15200000-0000-4000-8000-000000000001'),1,'apenas uma despesa criada');
SELECT is((SELECT count(*)::int FROM public.receitas WHERE empresa_id='15200000-0000-4000-8000-000000000001' AND valor=123.45 AND status='Pendente' AND data_recebimento IS NULL),1,'receita em reais e sem baixa');
SELECT is((SELECT count(*)::int FROM public.agent_actions WHERE tool_name='mcp_financeiro_revisao' AND run_id IN ('15200000-0000-4000-8000-000000000051','15200000-0000-4000-8000-000000000052','15200000-0000-4000-8000-000000000053')),3,'auditoria por decisão sem duplicar retry');
-- Revogar o app depois do pedido e antes da aprovação.
UPDATE auth.oauth_consents SET revoked_at=now() WHERE id='15200000-0000-4000-8000-000000000031';
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_financeiro_revisar('15200000-0000-4000-8000-000000000055',true)$$,'42501',NULL,'app revogado não materializa pedido pendente');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
