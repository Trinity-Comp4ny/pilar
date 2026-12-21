-- Mesma fila protegida para o chat interno, sem escrita externa.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(15);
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



SELECT set_config('request.jwt.claims','{"sub":"15300000-0000-4000-8000-000000000011","session_id":"15300000-0000-4000-8000-000000000042","client_id":"15300000-0000-4000-8000-000000000021","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_projetos_preparar_chat('15300000-0000-4000-8000-000000000051','Revisão','15300000-0000-4000-8000-000000000061')$$,'42501',NULL,'OAuth não usa caminho interno');
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"15300000-0000-4000-8000-000000000011","session_id":"15300000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_projetos_preparar_chat('15300000-0000-4000-8000-000000000052','Revisão','15300000-0000-4000-8000-000000000061')$$,'22023',NULL,'outro tenant');
SELECT throws_ok($$SELECT public.mcp_projetos_preparar_chat('15300000-0000-4000-8000-000000000051','Concluído','15300000-0000-4000-8000-000000000061')$$,'22023',NULL,'estado terminal');
SELECT throws_ok($$SELECT public.mcp_projetos_preparar_chat('15300000-0000-4000-8000-000000000051','Em andamento','15300000-0000-4000-8000-000000000061')$$,'22023',NULL,'sem mudança');
SELECT is(public.mcp_projetos_preparar_chat('15300000-0000-4000-8000-000000000051','Revisão','15300000-0000-4000-8000-000000000061')->>'status','pending_review','preparo');
SELECT is(public.mcp_projetos_preparar_chat('15300000-0000-4000-8000-000000000051','Revisão','15300000-0000-4000-8000-000000000061')->>'id',public.mcp_projetos_preparar_chat('15300000-0000-4000-8000-000000000051','Revisão','15300000-0000-4000-8000-000000000061')->>'id','idempotência');
RESET ROLE;
SELECT is((SELECT status::text FROM public.projetos WHERE id='15300000-0000-4000-8000-000000000051'),'Em andamento','antes da aprovação');
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_projetos_revisar((SELECT id FROM public.agent_runs WHERE agent_type='mcp_projeto_status' AND status='pending_review'),true)->>'status','executed','mesma revisão humana');
SELECT is(public.mcp_projetos_revisar((SELECT id FROM public.agent_runs WHERE agent_type='mcp_projeto_status'),true)->>'status','executed','retry');
RESET ROLE;
SELECT is((SELECT status::text FROM public.projetos WHERE id='15300000-0000-4000-8000-000000000051'),'Revisão','status efetivo');
SELECT is((SELECT count(*)::int FROM public.agent_actions WHERE tool_name='mcp_projetos_revisar' AND run_id IN (SELECT id FROM public.agent_runs WHERE empresa_id='15300000-0000-4000-8000-000000000001')),1,'auditoria única');
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_projetos_preparar_chat('15300000-0000-4000-8000-000000000051','Execução','15300000-0000-4000-8000-000000000062')->>'status','pending_review','segundo preparo');
RESET ROLE;
UPDATE public.projetos SET status='Planejamento' WHERE id='15300000-0000-4000-8000-000000000051';
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_projetos_revisar((SELECT id FROM public.agent_runs WHERE agent_type='mcp_projeto_status' AND status='pending_review'),true)$$,'40001',NULL,'snapshot obsoleto não aprova');
SELECT is(public.mcp_projetos_revisar((SELECT id FROM public.agent_runs WHERE agent_type='mcp_projeto_status' AND status='pending_review'),false)->>'status','rejected','rejeição humana');
RESET ROLE;
SELECT is((SELECT status::text FROM public.projetos WHERE id='15300000-0000-4000-8000-000000000051'),'Planejamento','rejeição não alterou');
SELECT * FROM finish();
ROLLBACK;
