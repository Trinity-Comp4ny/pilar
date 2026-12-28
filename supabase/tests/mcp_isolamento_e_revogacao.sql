-- MCP: dois escritórios e revogação entre o pedido e o "sim" da conversa.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(22);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('2b500000-0000-4000-8000-000000000001','Isolamento A',NULL,true,'{"projetos":true}'),
 ('2b500000-0000-4000-8000-000000000002','Isolamento B',NULL,true,'{"projetos":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('2b500000-0000-4000-8000-000000000011','iso-a@example.invalid','{}','authenticated','authenticated'),
 ('2b500000-0000-4000-8000-000000000012','iso-b@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('2b500000-0000-4000-8000-000000000011','2b500000-0000-4000-8000-000000000001','Iso','A','iso-a@example.invalid','admin',true),
 ('2b500000-0000-4000-8000-000000000012','2b500000-0000-4000-8000-000000000002','Iso','B','iso-b@example.invalid','admin',true);
INSERT INTO auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('2b500000-0000-4000-8000-000000000021','dynamic','https://example.invalid/a','authorization_code,refresh_token','public','none'),
 ('2b500000-0000-4000-8000-000000000022','dynamic','https://example.invalid/b','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents(id,user_id,client_id,scopes,granted_at) VALUES
 ('2b500000-0000-4000-8000-000000000031','2b500000-0000-4000-8000-000000000011','2b500000-0000-4000-8000-000000000021','openid',now()-interval '1 hour'),
 ('2b500000-0000-4000-8000-000000000032','2b500000-0000-4000-8000-000000000012','2b500000-0000-4000-8000-000000000022','openid',now()-interval '1 hour');
-- 41/43: sessões humanas. 42/44: sessões dos apps. 45: outra sessão do app de A, sem pedido.
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('2b500000-0000-4000-8000-000000000041','2b500000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('2b500000-0000-4000-8000-000000000042','2b500000-0000-4000-8000-000000000011','2b500000-0000-4000-8000-000000000021',now(),now()),
 ('2b500000-0000-4000-8000-000000000043','2b500000-0000-4000-8000-000000000012',NULL,now(),now()),
 ('2b500000-0000-4000-8000-000000000044','2b500000-0000-4000-8000-000000000012','2b500000-0000-4000-8000-000000000022',now(),now()),
 ('2b500000-0000-4000-8000-000000000045','2b500000-0000-4000-8000-000000000011','2b500000-0000-4000-8000-000000000021',now(),now());
INSERT INTO public.projetos(id,empresa_id,nome,status) VALUES
 ('2b500000-0000-4000-8000-000000000051','2b500000-0000-4000-8000-000000000001','Casa A','Em andamento');
INSERT INTO public.tarefas(id,empresa_id,projeto_id,titulo,status) VALUES
 ('2b500000-0000-4000-8000-000000000061','2b500000-0000-4000-8000-000000000001','2b500000-0000-4000-8000-000000000051','Só de A','a_fazer');
SET LOCAL session_replication_role='origin';

-- Os dois gestores ligam as permissões, cada um para o próprio app.
SELECT set_config('request.jwt.claims','{"sub":"2b500000-0000-4000-8000-000000000011","session_id":"2b500000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT public.mcp_projetos_definir_permissao('2b500000-0000-4000-8000-000000000021',true);
SELECT public.mcp_tarefas_definir_permissao('2b500000-0000-4000-8000-000000000021',true);
RESET ROLE;
SELECT set_config('request.jwt.claims','{"sub":"2b500000-0000-4000-8000-000000000012","session_id":"2b500000-0000-4000-8000-000000000043","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT public.mcp_projetos_definir_permissao('2b500000-0000-4000-8000-000000000022',true);
SELECT public.mcp_tarefas_definir_permissao('2b500000-0000-4000-8000-000000000022',true);
RESET ROLE;

CREATE FUNCTION pg_temp.run_de(p_tipo text) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type=p_tipo AND empresa_id='2b500000-0000-4000-8000-000000000001';
$$;
-- Confirmação como o servidor MCP faz: usuário 1x, app 2x, sessão 4x.
CREATE FUNCTION pg_temp.confirmar(p_tipo text,u int DEFAULT 11,c int DEFAULT 21,s int DEFAULT 42)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE v jsonb; base text := '2b500000-0000-4000-8000-0000000000';
BEGIN
  IF p_tipo='tarefa' THEN
    v := public.mcp_tarefas_confirmar(pg_temp.run_de('mcp_tarefa_status'),(base||u)::uuid,(base||c)::uuid,(base||s)::uuid);
  ELSE
    v := public.mcp_projetos_confirmar(pg_temp.run_de('mcp_projeto_status'),(base||u)::uuid,(base||c)::uuid,(base||s)::uuid);
  END IF;
  RETURN v->>'status';
END;
$$;

SET LOCAL ROLE service_role;
SELECT is(public.mcp_tarefas_preparar(jsonb_build_object('empresa_id','2b500000-0000-4000-8000-000000000001',
  'usuario_id','2b500000-0000-4000-8000-000000000011','client_id','2b500000-0000-4000-8000-000000000021',
  'tarefa_ids',jsonb_build_array('2b500000-0000-4000-8000-000000000061'),
  'chave_requisicao','2b500000-0000-4000-8000-000000000071','status_destino','concluida'),
  '2b500000-0000-4000-8000-000000000042')->>'status','pending_review','A prepara a tarefa');
SELECT is(public.mcp_projetos_preparar(jsonb_build_object('empresa_id','2b500000-0000-4000-8000-000000000001',
  'usuario_id','2b500000-0000-4000-8000-000000000011','client_id','2b500000-0000-4000-8000-000000000021',
  'projeto_id','2b500000-0000-4000-8000-000000000051',
  'chave_requisicao','2b500000-0000-4000-8000-000000000072','status_destino','Revisão'),
  '2b500000-0000-4000-8000-000000000042')->>'status','pending_review','A prepara o projeto');

-- Outro escritório, outro app e outra sessão não confirmam.
SELECT throws_ok($$SELECT pg_temp.confirmar('tarefa',12,22,44)$$,'42501',NULL,'B não confirma tarefa de A');
SELECT throws_ok($$SELECT pg_temp.confirmar('projeto',12,22,44)$$,'42501',NULL,'B não confirma projeto de A');
SELECT throws_ok($$SELECT pg_temp.confirmar('tarefa',11,22,42)$$,'42501',NULL,'outro app não confirma');
SELECT throws_ok($$SELECT pg_temp.confirmar('tarefa',11,21,45)$$,'42501',NULL,'outra sessão não confirma');
RESET ROLE;

-- B não lê nem decide o que é de A, pelo app dele ou pela Pilar.
SELECT set_config('request.jwt.claims','{"sub":"2b500000-0000-4000-8000-000000000012","session_id":"2b500000-0000-4000-8000-000000000044","client_id":"2b500000-0000-4000-8000-000000000022","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.tarefas WHERE empresa_id='2b500000-0000-4000-8000-000000000001')
  +(SELECT count(*)::int FROM public.projetos WHERE empresa_id='2b500000-0000-4000-8000-000000000001')
  +(SELECT count(*)::int FROM public.agent_runs WHERE empresa_id='2b500000-0000-4000-8000-000000000001'),
  0,'o app de B não lê nada de A');
SELECT set_config('request.method','POST',true);
SELECT throws_ok($$SELECT seguranca.pre_request_app_externo()$$,'PGRST',NULL,'app externo não grava pela API');
SELECT set_config('request.jwt.claims','{"sub":"2b500000-0000-4000-8000-000000000012","session_id":"2b500000-0000-4000-8000-000000000043","role":"authenticated","aal":"aal2"}',true);
SELECT throws_ok($$SELECT public.mcp_tarefas_revisar(pg_temp.run_de('mcp_tarefa_status'),true)$$,'42501',NULL,'B não aprova na Pilar');
RESET ROLE;

-- Cada corte abaixo acontece depois do pedido e antes do "sim".
UPDATE auth.oauth_consents SET revoked_at=now() WHERE id='2b500000-0000-4000-8000-000000000031';
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.confirmar('tarefa')$$,'42501',NULL,'app revogado: tarefa');
SELECT throws_ok($$SELECT pg_temp.confirmar('projeto')$$,'42501',NULL,'app revogado: projeto');
RESET ROLE;
UPDATE auth.oauth_consents SET revoked_at=NULL WHERE id='2b500000-0000-4000-8000-000000000031';

UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE id='2b500000-0000-4000-8000-000000000042';
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.confirmar('tarefa')$$,'42501',NULL,'sessão vencida: tarefa');
SELECT throws_ok($$SELECT pg_temp.confirmar('projeto')$$,'42501',NULL,'sessão vencida: projeto');
RESET ROLE;
UPDATE auth.sessions SET not_after=NULL WHERE id='2b500000-0000-4000-8000-000000000042';

SET LOCAL session_replication_role='replica';
UPDATE public.profiles SET desativado_em=now() WHERE id='2b500000-0000-4000-8000-000000000011';
SET LOCAL session_replication_role='origin';
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.confirmar('tarefa')$$,'42501',NULL,'usuário desativado: tarefa');
SELECT throws_ok($$SELECT pg_temp.confirmar('projeto')$$,'42501',NULL,'usuário desativado: projeto');
RESET ROLE;
SET LOCAL session_replication_role='replica';
UPDATE public.profiles SET desativado_em=NULL WHERE id='2b500000-0000-4000-8000-000000000011';
UPDATE public.agent_runs SET created_at=now()-interval '16 minutes' WHERE empresa_id='2b500000-0000-4000-8000-000000000001';
SET LOCAL session_replication_role='origin';
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.confirmar('tarefa')$$,'22023',NULL,'pedido velho: tarefa');
SELECT throws_ok($$SELECT pg_temp.confirmar('projeto')$$,'22023',NULL,'pedido velho: projeto');
RESET ROLE;
SELECT is((SELECT status FROM public.tarefas WHERE id='2b500000-0000-4000-8000-000000000061'),'a_fazer','tarefa intacta');
SELECT is((SELECT status::text FROM public.projetos WHERE id='2b500000-0000-4000-8000-000000000051'),'Em andamento','projeto intacto');

-- Sem corte nenhum o mesmo pedido passa: prova que as recusas acima foram pelo corte.
SET LOCAL session_replication_role='replica';
UPDATE public.agent_runs SET created_at=now() WHERE empresa_id='2b500000-0000-4000-8000-000000000001';
SET LOCAL session_replication_role='origin';
SET LOCAL ROLE service_role;
SELECT is(pg_temp.confirmar('tarefa'),'executed','o dono confirma');
SELECT is(pg_temp.confirmar('tarefa'),'executed','confirmar de novo não repete');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.agent_actions WHERE run_id=pg_temp.run_de('mcp_tarefa_status')
  AND tool_name='mcp_tarefas_revisar'),1,'uma execução na auditoria');

SELECT * FROM finish();
ROLLBACK;
