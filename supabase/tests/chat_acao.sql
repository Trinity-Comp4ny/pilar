-- Chat: grava pelo mesmo mecanismo do conector, sem app, sob o RLS da pessoa e com o mesmo desfazer.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(12);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('3e900000-0000-4000-8000-000000000001','Chat A',NULL,true,'{"clientes":true}'),
 ('3e900000-0000-4000-8000-000000000002','Chat B',NULL,true,'{"clientes":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('3e900000-0000-4000-8000-000000000011','chat-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('3e900000-0000-4000-8000-000000000011','3e900000-0000-4000-8000-000000000001','Chat','A','chat-a@example.invalid','admin',true);
INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES
 ('3e900000-0000-4000-8000-000000000041','3e900000-0000-4000-8000-000000000011',now(),now());
INSERT INTO public.clientes(id,empresa_id,nome) VALUES ('3e900000-0000-4000-8000-000000000051','3e900000-0000-4000-8000-000000000002','Alheio');
SET LOCAL session_replication_role='origin';

CREATE FUNCTION pg_temp.preparar(acao text,id uuid,dados jsonb,chave int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.chat_acao_preparar(acao,id,dados,jsonb_build_object(
    'empresa_id','3e900000-0000-4000-8000-000000000001','usuario_id','3e900000-0000-4000-8000-000000000011',
    'chave_requisicao','3e900000-0000-4000-8000-'||lpad(chave::text,12,'0')));
$$;
CREATE FUNCTION pg_temp.run_de(chave int) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type='mcp_acao' AND idempotency_key LIKE 'chat-acao:%-'||lpad(chave::text,12,'0');
$$;
CREATE FUNCTION pg_temp.confirmar(run uuid,aprovar boolean DEFAULT true) RETURNS text LANGUAGE sql AS $$
  SELECT public.chat_acao_confirmar(run,'3e900000-0000-4000-8000-000000000011',aprovar)->>'status';
$$;
CREATE FUNCTION pg_temp.clientes() RETURNS int LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*)::int FROM public.clientes WHERE empresa_id='3e900000-0000-4000-8000-000000000001' AND deleted_at IS NULL;
$$;

SELECT ok(NOT has_function_privilege('authenticated','public.chat_acao_preparar(text,uuid,jsonb,jsonb)','EXECUTE'),'o navegador não prepara direto');
SELECT ok(NOT has_function_privilege('authenticated','public.chat_acao_confirmar(uuid,uuid,boolean)','EXECUTE'),'nem confirma direto');

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('cliente_criar',NULL,'{"nome":"X","cpf_cnpj":"1"}',100)$$,'22023',NULL,'as mesmas colunas do conector');
SELECT throws_ok($$SELECT pg_temp.preparar('cliente_editar','3e900000-0000-4000-8000-000000000051','{"nome":"Meu"}',101)$$,'22023',NULL,'não edita cliente de outro escritório');
SELECT is(pg_temp.preparar('cliente_criar',NULL,'{"nome":"Marta"}',110)->>'status','pending_review','prepara o cliente');
SELECT is(pg_temp.clientes(),0,'preparar não grava');
SELECT is(pg_temp.confirmar(pg_temp.run_de(110)),'executed','confirma');
SELECT is(pg_temp.clientes(),1,'gravou um');
SELECT is(pg_temp.confirmar(pg_temp.run_de(110)),'executed','confirmar de novo não repete');
SELECT pg_temp.preparar('cliente_criar',NULL,'{"nome":"Recusado"}',111);
SELECT is(pg_temp.confirmar(pg_temp.run_de(111),false),'rejected','o não é respeitado');
SELECT is(pg_temp.clientes(),1,'recusado não grava');
RESET ROLE;

SELECT set_config('request.jwt.claims','{"sub":"3e900000-0000-4000-8000-000000000011","session_id":"3e900000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
CREATE TEMP TABLE alvo AS SELECT pg_temp.run_de(110) AS id;
GRANT SELECT ON alvo TO authenticated;
SET LOCAL ROLE authenticated;
SELECT is((SELECT public.mcp_acao_desfazer(id)->>'status' FROM alvo),'desfeito','o desfazer da Pilar vale para o chat');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
