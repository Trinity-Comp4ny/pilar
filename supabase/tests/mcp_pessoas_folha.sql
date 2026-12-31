-- MCP: cadastrar pessoa e fechar folha. O app prepara; a aprovação usa as funções do chat.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(10);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('5d200000-0000-4000-8000-000000000001','Pessoas A',NULL,true,'{"financeiro":true,"pessoas":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('5d200000-0000-4000-8000-000000000011','pes-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('5d200000-0000-4000-8000-000000000011','5d200000-0000-4000-8000-000000000001','Pes','A','pes-a@example.invalid','admin',true);
INSERT INTO auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('5d200000-0000-4000-8000-000000000021','dynamic','https://example.invalid/a','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents(id,user_id,client_id,scopes,granted_at) VALUES
 ('5d200000-0000-4000-8000-000000000031','5d200000-0000-4000-8000-000000000011','5d200000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('5d200000-0000-4000-8000-000000000041','5d200000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('5d200000-0000-4000-8000-000000000042','5d200000-0000-4000-8000-000000000011','5d200000-0000-4000-8000-000000000021',now(),now());
SET LOCAL session_replication_role='origin';

CREATE FUNCTION pg_temp.humano() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims','{"sub":"5d200000-0000-4000-8000-000000000011","session_id":"5d200000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
$$;
CREATE FUNCTION pg_temp.quem(chave int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('empresa_id','5d200000-0000-4000-8000-000000000001',
    'usuario_id','5d200000-0000-4000-8000-000000000011','client_id','5d200000-0000-4000-8000-000000000021',
    'chave_requisicao','5d200000-0000-4000-8000-'||lpad(chave::text,12,'0'));
$$;
CREATE FUNCTION pg_temp.pessoa(chave int,extra jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.mcp_operacao_preparar_pessoa(
    '{"primeiro_nome":"Ana","sobrenome":"Prado","email":"ana@example.invalid","salario_fixo":5000}'::jsonb||extra,
    pg_temp.quem(chave),'5d200000-0000-4000-8000-000000000042');
$$;
CREATE FUNCTION pg_temp.run_de(chave int) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type='mcp_operacao' AND idempotency_key LIKE '%:%-'||lpad(chave::text,12,'0');
$$;

SELECT ok(NOT has_function_privilege('authenticated','public.mcp_operacao_preparar_pessoa(jsonb,jsonb,uuid)','EXECUTE'),'o navegador não prepara');

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.pessoa(1)$$,'42501',NULL,'sem a permissão de Pessoas, nada');
RESET ROLE;
SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT public.mcp_acao_definir_permissao('5d200000-0000-4000-8000-000000000021','pessoas',true);
SELECT public.mcp_financeiro_definir_permissao('5d200000-0000-4000-8000-000000000021',true);
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.pessoa(2,'{"cpf":"000.000.000-00"}')$$,'22023',NULL,'CPF não passa pelo app');
SELECT is(pg_temp.pessoa(3)->>'status','pending_review','prepara a pessoa');
SELECT public.mcp_operacao_preparar_financeiro('fechar_folha','{"mes":11,"ano":2026}',pg_temp.quem(4),'5d200000-0000-4000-8000-000000000042');
RESET ROLE;

SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_operacao_revisar(pg_temp.run_de(3),true)->>'status','executed','a pessoa aprova o cadastro');
RESET ROLE;
SELECT is((SELECT salario_fixo::int FROM public.pessoas WHERE email='ana@example.invalid'),5000,'cadastrou com o salário');
SELECT is((SELECT count(*)::int FROM public.agent_actions WHERE run_id=pg_temp.run_de(3) AND (args ? 'dados' OR args ? 'valor')),0,'auditoria sem salário');

SET LOCAL ROLE authenticated;
SELECT is(public.mcp_operacao_revisar(pg_temp.run_de(4),true)->>'status','executed','a pessoa fecha a folha');
RESET ROLE;
SELECT is((SELECT salario_fixo::int FROM public.folha_pagamento WHERE empresa_id='5d200000-0000-4000-8000-000000000001' AND mes=11 AND ano=2026),5000,'folha com a conta da tela');

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT public.mcp_operacao_preparar_financeiro('fechar_folha','{"mes":11,"ano":2026}',pg_temp.quem(5),'5d200000-0000-4000-8000-000000000042')$$,'22023',NULL,'folha fechada não repete');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
