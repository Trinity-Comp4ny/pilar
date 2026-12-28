-- MCP: criar e editar tarefa só com confirmação, no próprio escritório, com desfazer.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(14);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('2c600000-0000-4000-8000-000000000001','Edição A',NULL,true,'{"projetos":true}'),
 ('2c600000-0000-4000-8000-000000000002','Edição B',NULL,true,'{"projetos":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('2c600000-0000-4000-8000-000000000011','edit-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('2c600000-0000-4000-8000-000000000011','2c600000-0000-4000-8000-000000000001','Edit','A','edit-a@example.invalid','admin',true);
INSERT INTO auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('2c600000-0000-4000-8000-000000000021','dynamic','https://example.invalid/a','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents(id,user_id,client_id,scopes,granted_at) VALUES
 ('2c600000-0000-4000-8000-000000000031','2c600000-0000-4000-8000-000000000011','2c600000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('2c600000-0000-4000-8000-000000000041','2c600000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('2c600000-0000-4000-8000-000000000042','2c600000-0000-4000-8000-000000000011','2c600000-0000-4000-8000-000000000021',now(),now());
INSERT INTO public.projetos(id,empresa_id,nome,status) VALUES
 ('2c600000-0000-4000-8000-000000000051','2c600000-0000-4000-8000-000000000001','Casa A','Em andamento'),
 ('2c600000-0000-4000-8000-000000000052','2c600000-0000-4000-8000-000000000002','Casa B','Em andamento');
INSERT INTO public.pessoas(id,empresa_id,nome,primeiro_nome,sobrenome,email) VALUES
 ('2c600000-0000-4000-8000-000000000071','2c600000-0000-4000-8000-000000000001','Ana Souza','Ana','Souza','ana@example.invalid'),
 ('2c600000-0000-4000-8000-000000000072','2c600000-0000-4000-8000-000000000001','Ana Lima','Ana','Lima','analima@example.invalid'),
 ('2c600000-0000-4000-8000-000000000073','2c600000-0000-4000-8000-000000000002','Bruno B','Bruno','B','bruno@example.invalid');
SET LOCAL session_replication_role='origin';

SELECT set_config('request.jwt.claims','{"sub":"2c600000-0000-4000-8000-000000000011","session_id":"2c600000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT public.mcp_projetos_definir_permissao('2c600000-0000-4000-8000-000000000021',true);
SELECT public.mcp_tarefas_definir_permissao('2c600000-0000-4000-8000-000000000021',true);
RESET ROLE;

CREATE FUNCTION pg_temp.preparar(extra jsonb,chave text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.mcp_tarefa_edicao_preparar(jsonb_build_object(
    'empresa_id','2c600000-0000-4000-8000-000000000001','usuario_id','2c600000-0000-4000-8000-000000000011',
    'client_id','2c600000-0000-4000-8000-000000000021',
    'chave_requisicao','2c600000-0000-4000-8000-0000000000'||chave)||extra,
    '2c600000-0000-4000-8000-000000000042');
$$;
CREATE FUNCTION pg_temp.confirmar(run uuid) RETURNS text LANGUAGE sql AS $$
  SELECT public.mcp_tarefa_edicao_confirmar(run,'2c600000-0000-4000-8000-000000000011',
    '2c600000-0000-4000-8000-000000000021','2c600000-0000-4000-8000-000000000042')->>'status';
$$;
CREATE FUNCTION pg_temp.run_de(chave text) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type='mcp_tarefa_edicao'
    AND idempotency_key LIKE '%:2c600000-0000-4000-8000-0000000000'||chave;
$$;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('{"projeto_id":"2c600000-0000-4000-8000-000000000052","titulo":"x"}','81')$$,
  '22023',NULL,'não cria no projeto de outro escritório');
SELECT is(pg_temp.preparar('{"projeto_id":"2c600000-0000-4000-8000-000000000051","titulo":"x","responsavel":"Bruno"}','82')->>'status',
  'responsavel_indefinido','pessoa de outro escritório não existe aqui');
SELECT is(pg_temp.preparar('{"projeto_id":"2c600000-0000-4000-8000-000000000051","titulo":"x","responsavel":"Ana"}','83')->'opcoes',
  '["Ana Lima","Ana Souza"]'::jsonb,'nome ambíguo devolve as opções');
SELECT is(pg_temp.preparar('{"projeto_id":"2c600000-0000-4000-8000-000000000051","titulo":"Revisar planta","prazo":"2027-01-10","responsavel":"ana souza"}','84')->>'status',
  'pending_review','prepara a criação');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.tarefas WHERE empresa_id='2c600000-0000-4000-8000-000000000001'),0,'preparar não cria nada');

SET LOCAL ROLE service_role;
SELECT is(pg_temp.confirmar(pg_temp.run_de('84')),'executed','confirmar cria');
SELECT is(pg_temp.confirmar(pg_temp.run_de('84')),'executed','confirmar de novo não repete');
RESET ROLE;
SELECT results_eq($$SELECT titulo,prazo::text,responsavel_id::text,status FROM public.tarefas WHERE empresa_id='2c600000-0000-4000-8000-000000000001'$$,
  $$VALUES ('Revisar planta','2027-01-10','2c600000-0000-4000-8000-000000000071','a_fazer')$$,'uma tarefa, com prazo e responsável');

SET LOCAL ROLE service_role;
SELECT is(pg_temp.preparar(jsonb_build_object('tarefa_id',(SELECT result->>'tarefa_id' FROM public.agent_runs WHERE id=pg_temp.run_de('84')),
  'prazo','2027-02-01','responsavel','Ana Lima'),'85')->>'status','pending_review','prepara a edição');
SELECT is(pg_temp.confirmar(pg_temp.run_de('85')),'executed','confirmar edita');
RESET ROLE;
SELECT results_eq($$SELECT t.prazo::text,r.pessoa_id::text FROM public.tarefas t JOIN public.tarefa_responsaveis r ON r.tarefa_id=t.id
  WHERE t.empresa_id='2c600000-0000-4000-8000-000000000001'$$,
  $$VALUES ('2027-02-01','2c600000-0000-4000-8000-000000000072')$$,'um responsável só, o novo');

SELECT set_config('request.jwt.claims','{"sub":"2c600000-0000-4000-8000-000000000011","session_id":"2c600000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_tarefa_edicao_desfazer(pg_temp.run_de('85'))->>'status','desfeito','desfaz a edição');
RESET ROLE;
SELECT results_eq($$SELECT t.prazo::text,r.pessoa_id::text FROM public.tarefas t JOIN public.tarefa_responsaveis r ON r.tarefa_id=t.id
  WHERE t.empresa_id='2c600000-0000-4000-8000-000000000001'$$,
  $$VALUES ('2027-01-10','2c600000-0000-4000-8000-000000000071')$$,'voltou como era');
SET LOCAL ROLE authenticated;
SELECT public.mcp_tarefa_edicao_desfazer(pg_temp.run_de('84'));
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.tarefas WHERE empresa_id='2c600000-0000-4000-8000-000000000001'),0,'desfazer a criação remove a tarefa');

SELECT * FROM finish();
ROLLBACK;
