-- MCP: converter e convidar. O app prepara; só a pessoa, na Pilar, aplica.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(13);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('5b200000-0000-4000-8000-000000000001','Operação A',NULL,true,'{"clientes":true,"projetos":true}'),
 ('5b200000-0000-4000-8000-000000000002','Operação B',NULL,true,'{"clientes":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('5b200000-0000-4000-8000-000000000011','operacao-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('5b200000-0000-4000-8000-000000000011','5b200000-0000-4000-8000-000000000001','Op','A','operacao-a@example.invalid','admin',true);
INSERT INTO auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('5b200000-0000-4000-8000-000000000021','dynamic','https://example.invalid/a','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents(id,user_id,client_id,scopes,granted_at) VALUES
 ('5b200000-0000-4000-8000-000000000031','5b200000-0000-4000-8000-000000000011','5b200000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('5b200000-0000-4000-8000-000000000041','5b200000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('5b200000-0000-4000-8000-000000000042','5b200000-0000-4000-8000-000000000011','5b200000-0000-4000-8000-000000000021',now(),now());
INSERT INTO public.leads(id,empresa_id,nome) VALUES
 ('5b200000-0000-4000-8000-000000000051','5b200000-0000-4000-8000-000000000001','Marta'),
 ('5b200000-0000-4000-8000-000000000052','5b200000-0000-4000-8000-000000000002','Alheio');
INSERT INTO public.clientes(id,empresa_id,nome) VALUES
 ('5b200000-0000-4000-8000-000000000061','5b200000-0000-4000-8000-000000000001','Lima');
SET LOCAL session_replication_role='origin';

CREATE FUNCTION pg_temp.humano() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims','{"sub":"5b200000-0000-4000-8000-000000000011","session_id":"5b200000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
$$;
CREATE FUNCTION pg_temp.preparar(operacao text,id uuid,email text,chave int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.mcp_operacao_preparar(operacao,id,email,jsonb_build_object(
    'empresa_id','5b200000-0000-4000-8000-000000000001','usuario_id','5b200000-0000-4000-8000-000000000011',
    'client_id','5b200000-0000-4000-8000-000000000021',
    'chave_requisicao','5b200000-0000-4000-8000-'||lpad(chave::text,12,'0')),'5b200000-0000-4000-8000-000000000042');
$$;
CREATE FUNCTION pg_temp.run_de(chave int) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type='mcp_operacao' AND idempotency_key LIKE '%:%-'||lpad(chave::text,12,'0');
$$;
CREATE FUNCTION pg_temp.clientes() RETURNS int LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*)::int FROM public.clientes WHERE empresa_id='5b200000-0000-4000-8000-000000000001';
$$;

SELECT ok(NOT has_function_privilege('authenticated','public.mcp_operacao_preparar(text,uuid,text,jsonb,uuid)','EXECUTE'),'o navegador não prepara');
SELECT ok(NOT has_function_privilege('service_role','public.mcp_operacao_revisar(uuid,boolean)','EXECUTE'),'o servidor não aprova');

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('converter_lead','5b200000-0000-4000-8000-000000000051',NULL,1)$$,'42501',NULL,'sem a permissão, nada');
RESET ROLE;
SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT public.mcp_acao_definir_permissao('5b200000-0000-4000-8000-000000000021','clientes',true);
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('converter_lead','5b200000-0000-4000-8000-000000000052',NULL,2)$$,'22023',NULL,'não converte lead de outro escritório');
SELECT throws_ok($$SELECT pg_temp.preparar('convidar_portal','5b200000-0000-4000-8000-000000000061','sem-arroba',3)$$,'22023',NULL,'e-mail inválido não passa');
SELECT is(pg_temp.preparar('converter_lead','5b200000-0000-4000-8000-000000000051',NULL,4)->>'status','pending_review','prepara a conversão');
SELECT is(pg_temp.preparar('convidar_portal','5b200000-0000-4000-8000-000000000061','Dono@Lima.test',5)#>>'{mudanca,email}','dono@lima.test','prepara o convite');
SELECT is(pg_temp.clientes(),1,'preparar não grava');
RESET ROLE;

SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT throws_ok($$INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status)
  VALUES('5b200000-0000-4000-8000-000000000001','5b200000-0000-4000-8000-000000000011','mcp_operacao','pending_review')$$,
  '42501',NULL,'a pessoa não fabrica um pedido');
SELECT is(public.mcp_operacao_revisar(pg_temp.run_de(4),true)->>'status','executed','a pessoa aprova');
SELECT is(pg_temp.clientes(),2,'virou cliente');
SELECT is(public.mcp_operacao_revisar(pg_temp.run_de(4),true)->>'status','executed','aprovar de novo não repete');
SELECT is(public.mcp_operacao_revisar(pg_temp.run_de(5),false)->>'status','rejected','e recusa o convite');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
