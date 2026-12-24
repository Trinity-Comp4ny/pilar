-- SPEC 151: autorização e preparação no mesmo commit, sem escrita externa.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(21);
SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas (id,nome,owner_id,onboarding_completed,features) VALUES
 ('15300000-0000-4000-8000-000000000001','MCP Grant A',NULL,TRUE,'{"projetos":true}'),
 ('15300000-0000-4000-8000-000000000002','MCP Grant B',NULL,TRUE,'{"projetos":true}');
INSERT INTO auth.users (id,email,raw_user_meta_data,aud,role) VALUES
 ('15300000-0000-4000-8000-000000000011','status-a@example.invalid','{}','authenticated','authenticated'),
 ('15300000-0000-4000-8000-000000000012','status-b@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles (id,empresa_id,first_name,last_name,email,role,onboarding_completed,financeiro_delegado) VALUES
 ('15300000-0000-4000-8000-000000000011','15300000-0000-4000-8000-000000000001','MCP','A','status-a@example.invalid','admin',TRUE,FALSE),
 ('15300000-0000-4000-8000-000000000012','15300000-0000-4000-8000-000000000002','MCP','B','status-b@example.invalid','admin',TRUE,FALSE);
INSERT INTO auth.oauth_clients (id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('15300000-0000-4000-8000-000000000021','dynamic','https://example.invalid/callback','authorization_code,refresh_token','public','none'),
 ('15300000-0000-4000-8000-000000000022','dynamic','https://example.invalid/other','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents (id,user_id,client_id,scopes,granted_at) VALUES
 ('15300000-0000-4000-8000-000000000031','15300000-0000-4000-8000-000000000011','15300000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions (id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('15300000-0000-4000-8000-000000000041','15300000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('15300000-0000-4000-8000-000000000042','15300000-0000-4000-8000-000000000011','15300000-0000-4000-8000-000000000021',now(),now()),
 ('15300000-0000-4000-8000-000000000043','15300000-0000-4000-8000-000000000012',NULL,now(),now());
INSERT INTO public.projetos(id,empresa_id,nome,status)
VALUES ('15300000-0000-4000-8000-000000000051','15300000-0000-4000-8000-000000000001','Projeto teste','Em andamento'),
       ('15300000-0000-4000-8000-000000000052','15300000-0000-4000-8000-000000000002','Outro escritório','Em andamento');
SET LOCAL session_replication_role = 'origin';


CREATE FUNCTION pg_temp.pedido(p_chave uuid DEFAULT '15300000-0000-4000-8000-000000000061') RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('empresa_id','15300000-0000-4000-8000-000000000001',
 'usuario_id','15300000-0000-4000-8000-000000000011','client_id','15300000-0000-4000-8000-000000000021',
 'projeto_id','15300000-0000-4000-8000-000000000051','chave_requisicao',p_chave,'status_destino','Revisão');
$$;
SELECT set_config('request.jwt.claims','{"sub":"15300000-0000-4000-8000-000000000011","session_id":"15300000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_projetos_permissao('15300000-0000-4000-8000-000000000021'),false,'sem opt-in');
SELECT throws_ok($$SELECT public.mcp_projetos_preparar(pg_temp.pedido(),'15300000-0000-4000-8000-000000000042')$$,'42501',NULL,'preparo service-only');
SELECT is(public.mcp_projetos_definir_permissao('15300000-0000-4000-8000-000000000021',true),true,'gestor habilita especificamente projetos');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT public.mcp_projetos_preparar(pg_temp.pedido()||'{"projeto_id":"15300000-0000-4000-8000-000000000052"}'::jsonb,'15300000-0000-4000-8000-000000000042')$$,'22023',NULL,'não acessa outro tenant');
SELECT throws_ok($$SELECT public.mcp_projetos_preparar(pg_temp.pedido()||'{"status_destino":"Cancelado"}'::jsonb,'15300000-0000-4000-8000-000000000042')$$,'22023',NULL,'não cancela projeto');
SELECT is(public.mcp_projetos_preparar(pg_temp.pedido(),'15300000-0000-4000-8000-000000000042')->>'status','pending_review','preparo pendente');
SELECT is(public.mcp_projetos_preparar(pg_temp.pedido(),'15300000-0000-4000-8000-000000000042')->>'id',public.mcp_projetos_preparar(pg_temp.pedido(),'15300000-0000-4000-8000-000000000042')->>'id','retry devolve id');
SELECT throws_ok($$SELECT public.mcp_projetos_preparar(pg_temp.pedido()||'{"status_destino":"Planejamento"}'::jsonb,'15300000-0000-4000-8000-000000000042')$$,'22023',NULL,'mesma chave não troca dados');
RESET ROLE;
SELECT is((SELECT status::text FROM public.projetos WHERE id='15300000-0000-4000-8000-000000000051'),'Em andamento','antes da aprovação projeto não muda');
SELECT set_config('request.jwt.claims','{"sub":"15300000-0000-4000-8000-000000000011","session_id":"15300000-0000-4000-8000-000000000042","client_id":"15300000-0000-4000-8000-000000000021","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_projetos_revisar('15300000-0000-4000-8000-000000000099',true)$$,'42501',NULL,'OAuth não aprova');
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"15300000-0000-4000-8000-000000000011","session_id":"15300000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_projetos_revisar((SELECT id FROM public.agent_runs WHERE agent_type='mcp_projeto_status' AND empresa_id='15300000-0000-4000-8000-000000000001'),true)->>'status','executed','aprovação humana');
SELECT is(public.mcp_projetos_revisar((SELECT id FROM public.agent_runs WHERE agent_type='mcp_projeto_status' AND empresa_id='15300000-0000-4000-8000-000000000001'),true)->>'status','executed','retry da aprovação');
RESET ROLE;
SELECT is((SELECT status::text FROM public.projetos WHERE id='15300000-0000-4000-8000-000000000051'),'Revisão','status efetivo após aprovação');
SELECT is((SELECT count(*)::int FROM public.agent_actions WHERE tool_name='mcp_projetos_revisar' AND run_id IN (SELECT id FROM public.agent_runs WHERE empresa_id='15300000-0000-4000-8000-000000000001')),1,'auditoria única');
SET LOCAL ROLE service_role;
SELECT is(public.mcp_projetos_preparar(pg_temp.pedido('15300000-0000-4000-8000-000000000062')||'{"status_destino":"Em andamento"}'::jsonb,'15300000-0000-4000-8000-000000000042')->>'status','pending_review','segundo pedido');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_projetos_definir_permissao('15300000-0000-4000-8000-000000000021',false),false,'revogação humana');
SELECT throws_ok($$SELECT public.mcp_projetos_revisar((SELECT id FROM public.agent_runs WHERE agent_type='mcp_projeto_status' AND empresa_id='15300000-0000-4000-8000-000000000001' AND status='pending_review'),true)$$,'42501',NULL,'revogação recusa aprovação');
RESET ROLE;
-- Concluir pela conversa e desfazer na Pilar.
SELECT set_config('request.jwt.claims','{"sub":"15300000-0000-4000-8000-000000000011","session_id":"15300000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_projetos_definir_permissao('15300000-0000-4000-8000-000000000021',true),true,'acesso liberado de novo');
RESET ROLE;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
SET LOCAL ROLE service_role;
SELECT is(public.mcp_projetos_confirmar((public.mcp_projetos_preparar(pg_temp.pedido('15300000-0000-4000-8000-000000000063')||'{"status_destino":"Concluído"}'::jsonb,
 '15300000-0000-4000-8000-000000000042')->>'id')::uuid,'15300000-0000-4000-8000-000000000011',
 '15300000-0000-4000-8000-000000000021','15300000-0000-4000-8000-000000000042')->>'status','executed','confirmado na conversa');
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"15300000-0000-4000-8000-000000000011","session_id":"15300000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_projetos_desfazer((SELECT id FROM public.agent_runs WHERE agent_type='mcp_projeto_status'
 AND result->>'via'='conversa'))->>'status','desfeito','desfeito na Pilar');
RESET ROLE;
SELECT is((SELECT status::text FROM public.projetos WHERE id='15300000-0000-4000-8000-000000000051'),'Revisão','volta ao status anterior');
SELECT * FROM finish();
ROLLBACK;
