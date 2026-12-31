-- MCP: baixas e cadastros com dinheiro. O app prepara; a aprovação usa as funções do chat.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(13);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('5c200000-0000-4000-8000-000000000001','Financeiro A',NULL,true,'{"financeiro":true,"projetos":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('5c200000-0000-4000-8000-000000000011','fin-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('5c200000-0000-4000-8000-000000000011','5c200000-0000-4000-8000-000000000001','Fin','A','fin-a@example.invalid','admin',true);
INSERT INTO auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('5c200000-0000-4000-8000-000000000021','dynamic','https://example.invalid/a','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents(id,user_id,client_id,scopes,granted_at) VALUES
 ('5c200000-0000-4000-8000-000000000031','5c200000-0000-4000-8000-000000000011','5c200000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('5c200000-0000-4000-8000-000000000041','5c200000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('5c200000-0000-4000-8000-000000000042','5c200000-0000-4000-8000-000000000011','5c200000-0000-4000-8000-000000000021',now(),now());
INSERT INTO public.receitas(id,empresa_id,descricao,valor,status,data_vencimento) VALUES
 ('5c200000-0000-4000-8000-000000000051','5c200000-0000-4000-8000-000000000001','Parcela Lima',1500,'Pendente','2026-12-20'),
 ('5c200000-0000-4000-8000-000000000052','5c200000-0000-4000-8000-000000000001','Parcela já recebida',900,'Recebido','2026-12-20'),
 ('5c200000-0000-4000-8000-000000000053','5c200000-0000-4000-8000-000000000001','Outra parcela',700,'Pendente','2026-12-22');
SET LOCAL session_replication_role='origin';

CREATE FUNCTION pg_temp.humano() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims','{"sub":"5c200000-0000-4000-8000-000000000011","session_id":"5c200000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
$$;
CREATE FUNCTION pg_temp.preparar(operacao text,dados jsonb,chave int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.mcp_operacao_preparar_financeiro(operacao,dados,jsonb_build_object(
    'empresa_id','5c200000-0000-4000-8000-000000000001','usuario_id','5c200000-0000-4000-8000-000000000011',
    'client_id','5c200000-0000-4000-8000-000000000021',
    'chave_requisicao','5c200000-0000-4000-8000-'||lpad(chave::text,12,'0')),'5c200000-0000-4000-8000-000000000042');
$$;
CREATE FUNCTION pg_temp.run_de(chave int) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type='mcp_operacao' AND idempotency_key LIKE '%:%-'||lpad(chave::text,12,'0');
$$;

SELECT ok(NOT has_function_privilege('authenticated','public.mcp_operacao_preparar_financeiro(text,jsonb,jsonb,uuid)','EXECUTE'),'o navegador não prepara');

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('marcar_recebido','{"id":"5c200000-0000-4000-8000-000000000051"}',1)$$,'42501',NULL,'sem a permissão de financeiro, nada');
RESET ROLE;
SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT public.mcp_financeiro_definir_permissao('5c200000-0000-4000-8000-000000000021',true);
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('marcar_recebido','{"id":"5c200000-0000-4000-8000-000000000052"}',2)$$,'22023',NULL,'não baixa o que já foi recebido');
SELECT is(pg_temp.preparar('marcar_recebido','{"id":"5c200000-0000-4000-8000-000000000051","data":"2026-12-21"}',3)#>>'{mudanca,valor}','1500.00','o valor vem do banco');
SELECT pg_temp.preparar('marcar_recebido','{"id":"5c200000-0000-4000-8000-000000000053"}',4);
SELECT is(pg_temp.preparar('criar_conta','{"nome":"Conta MCP","banco":"Inter","saldo_inicial":10}',5)->>'status','pending_review','prepara a conta');
RESET ROLE;

SELECT is((SELECT status::text FROM public.receitas WHERE id='5c200000-0000-4000-8000-000000000051'),'Pendente','preparar não baixa');
SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_operacao_revisar(pg_temp.run_de(3),true)->>'status','executed','a pessoa aprova a baixa');
SELECT is(public.mcp_operacao_revisar(pg_temp.run_de(3),true)->>'status','executed','aprovar de novo não repete');
SELECT is(public.mcp_operacao_revisar(pg_temp.run_de(5),true)->>'status','executed','a pessoa aprova a conta');
RESET ROLE;
SELECT is((SELECT status::text||' '||data_recebimento FROM public.receitas WHERE id='5c200000-0000-4000-8000-000000000051'),'Recebido 2026-12-21','baixou na data pedida');
SELECT is((SELECT count(*)::int FROM public.contas WHERE empresa_id='5c200000-0000-4000-8000-000000000001' AND nome='Conta MCP'),1,'criou uma conta');

-- Revogar depois do pedido: não aplica.
SET LOCAL ROLE authenticated;
SELECT public.mcp_financeiro_definir_permissao('5c200000-0000-4000-8000-000000000021',false);
SELECT throws_ok($$SELECT public.mcp_operacao_revisar(pg_temp.run_de(4),true)$$,'42501',NULL,'permissão revogada não materializa');
RESET ROLE;
SELECT is((SELECT status::text FROM public.receitas WHERE id='5c200000-0000-4000-8000-000000000053'),'Pendente','e nada foi baixado');
SELECT * FROM finish();
ROLLBACK;
