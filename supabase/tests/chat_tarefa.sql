-- Chat: cria tarefa pela mesma montagem do conector, só para a gestão, com confirmação e desfazer.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(10);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('4a100000-0000-4000-8000-000000000001','Tarefa A',NULL,true,'{"projetos":true}'),
 ('4a100000-0000-4000-8000-000000000002','Tarefa B',NULL,true,'{"projetos":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('4a100000-0000-4000-8000-000000000011','tarefa-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('4a100000-0000-4000-8000-000000000011','4a100000-0000-4000-8000-000000000001','Chat','A','tarefa-a@example.invalid','admin',true);
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES
 ('4a100000-0000-4000-8000-000000000041','4a100000-0000-4000-8000-000000000011',now(),now());
INSERT INTO public.projetos(id,empresa_id,nome,status) VALUES
 ('4a100000-0000-4000-8000-000000000051','4a100000-0000-4000-8000-000000000001','Casa A','Em andamento'),
 ('4a100000-0000-4000-8000-000000000052','4a100000-0000-4000-8000-000000000002','Casa B','Em andamento');
SET LOCAL session_replication_role='origin';

CREATE FUNCTION pg_temp.preparar(extra jsonb,chave int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.chat_tarefa_preparar(jsonb_build_object(
    'empresa_id','4a100000-0000-4000-8000-000000000001','usuario_id','4a100000-0000-4000-8000-000000000011',
    'chave_requisicao','4a100000-0000-4000-8000-'||lpad(chave::text,12,'0'))||extra);
$$;
CREATE FUNCTION pg_temp.run_de(chave int) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type='mcp_tarefa_edicao'
    AND idempotency_key LIKE 'chat-tarefa:%-'||lpad(chave::text,12,'0');
$$;
CREATE FUNCTION pg_temp.confirmar(run uuid,aprovar boolean DEFAULT true) RETURNS text LANGUAGE sql AS $$
  SELECT public.chat_tarefa_confirmar(run,'4a100000-0000-4000-8000-000000000011',aprovar)->>'status';
$$;
CREATE FUNCTION pg_temp.tarefas() RETURNS int LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*)::int FROM public.tarefas WHERE projeto_id='4a100000-0000-4000-8000-000000000051';
$$;

SELECT ok(NOT has_function_privilege('authenticated','public.chat_tarefa_preparar(jsonb)','EXECUTE'),'o navegador não prepara direto');
SELECT ok(NOT has_function_privilege('authenticated','public.chat_tarefa_confirmar(uuid,uuid,boolean)','EXECUTE'),'nem confirma direto');

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('{"projeto_id":"4a100000-0000-4000-8000-000000000052","titulo":"x"}',1)$$,
  '22023',NULL,'não cria no projeto de outro escritório');
SELECT is(pg_temp.preparar('{"projeto_id":"4a100000-0000-4000-8000-000000000051","titulo":"Revisar planta"}',2)->>'status',
  'pending_review','prepara a tarefa');
SELECT is(pg_temp.tarefas(),0,'preparar não grava');
SELECT is(pg_temp.confirmar(pg_temp.run_de(2)),'executed','confirma');
SELECT is(pg_temp.tarefas(),1,'criou uma');
SELECT pg_temp.preparar('{"projeto_id":"4a100000-0000-4000-8000-000000000051","titulo":"Recusada"}',3);
SELECT is(pg_temp.confirmar(pg_temp.run_de(3),false),'rejected','o não é respeitado');
SELECT is(pg_temp.tarefas(),1,'recusada não grava');
RESET ROLE;

SELECT set_config('request.jwt.claims','{"sub":"4a100000-0000-4000-8000-000000000011","session_id":"4a100000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
CREATE TEMP TABLE alvo AS SELECT pg_temp.run_de(2) AS id;
GRANT SELECT ON alvo TO authenticated;
SET LOCAL ROLE authenticated;
SELECT is((SELECT public.mcp_tarefa_edicao_desfazer(id)->>'status' FROM alvo),'desfeito','o desfazer da Pilar vale para o chat');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
