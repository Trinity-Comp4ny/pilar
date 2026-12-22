BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(13);

SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('a1730000-0000-4000-8000-000000000001','Audit A',NULL,true,'{"projetos":true}'),
 ('a1730000-0000-4000-8000-000000000002','Audit B',NULL,true,'{"projetos":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('a1730000-0000-4000-8000-000000000011','audit-a@example.invalid','{}','authenticated','authenticated'),
 ('a1730000-0000-4000-8000-000000000012','audit-b@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('a1730000-0000-4000-8000-000000000011','a1730000-0000-4000-8000-000000000001','Audit','A','audit-a@example.invalid','admin',true),
 ('a1730000-0000-4000-8000-000000000012','a1730000-0000-4000-8000-000000000002','Audit','B','audit-b@example.invalid','admin',true);
INSERT INTO public.agent_runs(id,empresa_id,created_by,agent_type,status,entity_type,input,result) VALUES
 ('a1730000-0000-4000-8000-000000000021','a1730000-0000-4000-8000-000000000001','a1730000-0000-4000-8000-000000000011','acao','pending_review','tarefa','{}','{}'),
 ('a1730000-0000-4000-8000-000000000022','a1730000-0000-4000-8000-000000000001','a1730000-0000-4000-8000-000000000011','mcp_lancamento_financeiro','pending_review','receita','{}','{}'),
 ('a1730000-0000-4000-8000-000000000023','a1730000-0000-4000-8000-000000000001','a1730000-0000-4000-8000-000000000011','mcp_projeto_status','pending_review','projeto','{}','{}'),
 ('a1730000-0000-4000-8000-000000000024','a1730000-0000-4000-8000-000000000001','a1730000-0000-4000-8000-000000000011','mcp_tarefa_status','pending_review','tarefa','{}','{}'),
 ('a1730000-0000-4000-8000-000000000025','a1730000-0000-4000-8000-000000000002','a1730000-0000-4000-8000-000000000012','acao','pending_review','tarefa','{}','{}');
SET LOCAL session_replication_role = 'origin';

SELECT set_config('request.jwt.claims','{"sub":"a1730000-0000-4000-8000-000000000011","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT ok(has_function_privilege('authenticated','seguranca.mcp_agent_action_insert_permitido(uuid)','EXECUTE'),'guard is callable by RLS evaluator');
SELECT ok(NOT has_function_privilege('anon','seguranca.mcp_agent_action_insert_permitido(uuid)','EXECUTE'),'anon cannot call guard');
SELECT is(seguranca.mcp_agent_action_insert_permitido('a1730000-0000-4000-8000-000000000021'),true,'ordinary agent audit remains available');
SELECT is(seguranca.mcp_agent_action_insert_permitido('a1730000-0000-4000-8000-000000000022'),false,'finance MCP audit blocked');
SELECT is(seguranca.mcp_agent_action_insert_permitido('a1730000-0000-4000-8000-000000000023'),false,'project MCP audit blocked');
SELECT is(seguranca.mcp_agent_action_insert_permitido('a1730000-0000-4000-8000-000000000024'),false,'task MCP audit blocked');
SELECT lives_ok($$INSERT INTO public.agent_actions(run_id,tool_name,args) VALUES
 ('a1730000-0000-4000-8000-000000000021','normal','{}')$$,'normal action insert allowed');
SELECT throws_ok($$INSERT INTO public.agent_actions(run_id,tool_name,args) VALUES
 ('a1730000-0000-4000-8000-000000000022','forged','{}')$$,'42501',NULL,'finance audit forgery denied');
SELECT throws_ok($$INSERT INTO public.agent_actions(run_id,tool_name,args) VALUES
 ('a1730000-0000-4000-8000-000000000023','forged','{}')$$,'42501',NULL,'project audit forgery denied');
SELECT throws_ok($$INSERT INTO public.agent_actions(run_id,tool_name,args) VALUES
 ('a1730000-0000-4000-8000-000000000024','forged','{}')$$,'42501',NULL,'task audit forgery denied');
SELECT throws_ok($$INSERT INTO public.agent_actions(run_id,tool_name,args) VALUES
 ('a1730000-0000-4000-8000-000000000025','cross-tenant','{}')$$,'42501',NULL,'foreign tenant still denied');
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT lives_ok($$INSERT INTO public.agent_actions(run_id,tool_name,args) VALUES
 ('a1730000-0000-4000-8000-000000000023','trusted-review','{}')$$,'trusted service can record reviewed MCP action');
RESET ROLE;

SELECT set_config('request.jwt.claims','{"sub":"a1730000-0000-4000-8000-000000000011","client_id":"a1730000-0000-4000-8000-000000000031","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
SELECT is(seguranca.mcp_agent_action_insert_permitido('a1730000-0000-4000-8000-000000000021'),false,'external OAuth cannot insert even ordinary audit');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
