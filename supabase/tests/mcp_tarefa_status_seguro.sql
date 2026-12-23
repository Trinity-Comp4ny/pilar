-- OAuth must only prepare task status. Real changes require Pilar review.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(21);
SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('19300000-0000-4000-8000-000000000001','Tarefa A',NULL,true,'{"projetos":true}'),
 ('19300000-0000-4000-8000-000000000002','Tarefa B',NULL,true,'{"projetos":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('19300000-0000-4000-8000-000000000011','tarefa-a@example.invalid','{}','authenticated','authenticated'),
 ('19300000-0000-4000-8000-000000000012','tarefa-b@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('19300000-0000-4000-8000-000000000011','19300000-0000-4000-8000-000000000001','Tarefa','A','tarefa-a@example.invalid','admin',true),
 ('19300000-0000-4000-8000-000000000012','19300000-0000-4000-8000-000000000002','Tarefa','B','tarefa-b@example.invalid','admin',true);
INSERT INTO auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method)
 VALUES('19300000-0000-4000-8000-000000000021','dynamic','https://example.invalid/callback','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents(id,user_id,client_id,scopes,granted_at)
 VALUES('19300000-0000-4000-8000-000000000031','19300000-0000-4000-8000-000000000011',
 '19300000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('19300000-0000-4000-8000-000000000041','19300000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('19300000-0000-4000-8000-000000000042','19300000-0000-4000-8000-000000000011',
 '19300000-0000-4000-8000-000000000021',now(),now()),
 ('19300000-0000-4000-8000-000000000043','19300000-0000-4000-8000-000000000012',NULL,now(),now());
INSERT INTO public.projetos(id,empresa_id,nome,status) VALUES
 ('19300000-0000-4000-8000-000000000051','19300000-0000-4000-8000-000000000001','Casa A','Em andamento'),
 ('19300000-0000-4000-8000-000000000052','19300000-0000-4000-8000-000000000002','Casa B','Em andamento');
INSERT INTO public.tarefas(id,empresa_id,projeto_id,titulo,status) VALUES
 ('19300000-0000-4000-8000-000000000061','19300000-0000-4000-8000-000000000001','19300000-0000-4000-8000-000000000051','A fazer','a_fazer'),
 ('19300000-0000-4000-8000-000000000062','19300000-0000-4000-8000-000000000002','19300000-0000-4000-8000-000000000052','Segredo','a_fazer');
SET LOCAL session_replication_role='origin';

CREATE FUNCTION pg_temp.pedido(p_chave uuid DEFAULT '19300000-0000-4000-8000-000000000071')
RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('empresa_id','19300000-0000-4000-8000-000000000001',
 'usuario_id','19300000-0000-4000-8000-000000000011','client_id','19300000-0000-4000-8000-000000000021',
 'tarefa_id','19300000-0000-4000-8000-000000000061','chave_requisicao',p_chave,'status_destino','fazendo');
$$;
SELECT set_config('request.jwt.claims',
 '{"sub":"19300000-0000-4000-8000-000000000011","session_id":"19300000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_tarefas_permissao('19300000-0000-4000-8000-000000000021'),false,'tarefa opt-in off by default');
SELECT throws_ok($$SELECT public.mcp_tarefas_definir_permissao('19300000-0000-4000-8000-000000000021',true)$$,'42501',NULL,
 'task grant requires project grant');
SELECT is(public.mcp_projetos_definir_permissao('19300000-0000-4000-8000-000000000021',true),true,'project grant separately enabled');
SELECT is(public.mcp_tarefas_permissao('19300000-0000-4000-8000-000000000021'),false,'project grant does not imply task grant');
SELECT is(public.mcp_tarefas_definir_permissao('19300000-0000-4000-8000-000000000021',true),true,'human allows task status');
SELECT ok(NOT has_function_privilege('authenticated','public.mcp_tarefas_preparar(jsonb,uuid)','EXECUTE'),'token cannot call preparer via Data API');
SELECT ok(NOT has_table_privilege('authenticated','seguranca.mcp_tarefas_grants','SELECT'),'private grant table');
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT public.mcp_tarefas_preparar(pg_temp.pedido()||
 '{"tarefa_id":"19300000-0000-4000-8000-000000000062"}'::jsonb,'19300000-0000-4000-8000-000000000042')$$,
 '22023',NULL,'cannot touch another company');
SELECT throws_ok($$SELECT public.mcp_tarefas_preparar(pg_temp.pedido()||
 '{"status_destino":"apagada"}'::jsonb,'19300000-0000-4000-8000-000000000042')$$,
 '22023',NULL,'disallow unsupported status');
SELECT is(public.mcp_tarefas_preparar(pg_temp.pedido(),'19300000-0000-4000-8000-000000000042')->>'status',
 'pending_review','valid request prepares only');
SELECT is(public.mcp_tarefas_preparar(pg_temp.pedido(),'19300000-0000-4000-8000-000000000042')->>'id',
 public.mcp_tarefas_preparar(pg_temp.pedido(),'19300000-0000-4000-8000-000000000042')->>'id','idempotent retry');
SELECT throws_ok($$SELECT public.mcp_tarefas_preparar(pg_temp.pedido()||
 '{"status_destino":"concluida"}'::jsonb,'19300000-0000-4000-8000-000000000042')$$,'22023',NULL,
 'idempotency forbids changed payload');
RESET ROLE;

SELECT is((SELECT status FROM public.tarefas WHERE id='19300000-0000-4000-8000-000000000061'),
 'a_fazer','status unchanged while awaiting approval');

SELECT set_config('request.jwt.claims',
 '{"sub":"19300000-0000-4000-8000-000000000011","session_id":"19300000-0000-4000-8000-000000000042","client_id":"19300000-0000-4000-8000-000000000021","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.mcp_tarefas_revisar((SELECT id FROM public.agent_runs
 WHERE agent_type='mcp_tarefa_status' LIMIT 1),true)$$,'42501',NULL,'external token cannot approve');
RESET ROLE;

SELECT set_config('request.jwt.claims',
 '{"sub":"19300000-0000-4000-8000-000000000011","session_id":"19300000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_tarefas_revisar((SELECT id FROM public.agent_runs
 WHERE agent_type='mcp_tarefa_status' AND empresa_id='19300000-0000-4000-8000-000000000001'),true)->>'status',
 'executed','Pilar human approves');
SELECT is(public.mcp_tarefas_revisar((SELECT id FROM public.agent_runs
 WHERE agent_type='mcp_tarefa_status' AND empresa_id='19300000-0000-4000-8000-000000000001'),true)->>'status',
 'executed','approval retry is safe');
RESET ROLE;
SELECT is((SELECT status FROM public.tarefas WHERE id='19300000-0000-4000-8000-000000000061'),
 'fazendo','task status updated once');
SELECT is((SELECT count(*)::int FROM public.agent_actions WHERE tool_name='mcp_tarefas_revisar'
 AND run_id IN (SELECT id FROM public.agent_runs WHERE agent_type='mcp_tarefa_status')),1,'single action audit');

SET LOCAL ROLE service_role;
SELECT is(public.mcp_tarefas_preparar(pg_temp.pedido('19300000-0000-4000-8000-000000000072')||
 '{"status_destino":"concluida"}'::jsonb,'19300000-0000-4000-8000-000000000042')->>'status',
 'pending_review','second request pending');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_tarefas_definir_permissao('19300000-0000-4000-8000-000000000021',false),false,'human revokes task access');
SELECT throws_ok($$SELECT public.mcp_tarefas_revisar((SELECT id FROM public.agent_runs
 WHERE agent_type='mcp_tarefa_status' AND status='pending_review'),true)$$,'42501',NULL,
 'revocation blocks pending approvals');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
