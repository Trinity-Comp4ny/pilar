-- MCP: cadastros só com a permissão do domínio e a confirmação, sob o RLS do usuário, com desfazer.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(33);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('3e800000-0000-4000-8000-000000000001','Cadastro A',NULL,true,'{"clientes":true,"propostas":true,"projetos":true,"obras":true,"pessoas":true}'),
 ('3e800000-0000-4000-8000-000000000002','Cadastro B',NULL,true,'{"clientes":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('3e800000-0000-4000-8000-000000000011','cadastro-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('3e800000-0000-4000-8000-000000000011','3e800000-0000-4000-8000-000000000001','Cadastro','A','cadastro-a@example.invalid','admin',true);
INSERT INTO auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('3e800000-0000-4000-8000-000000000021','dynamic','https://example.invalid/a','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents(id,user_id,client_id,scopes,granted_at) VALUES
 ('3e800000-0000-4000-8000-000000000031','3e800000-0000-4000-8000-000000000011','3e800000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('3e800000-0000-4000-8000-000000000041','3e800000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('3e800000-0000-4000-8000-000000000042','3e800000-0000-4000-8000-000000000011','3e800000-0000-4000-8000-000000000021',now(),now());
INSERT INTO public.clientes(id,empresa_id,nome) VALUES ('3e800000-0000-4000-8000-000000000051','3e800000-0000-4000-8000-000000000002','Alheio');
INSERT INTO public.projetos(id,empresa_id,nome) VALUES ('3e800000-0000-4000-8000-000000000061','3e800000-0000-4000-8000-000000000001','Casa');
INSERT INTO public.obras(id,empresa_id,projeto_id,nome,created_by) VALUES ('3e800000-0000-4000-8000-000000000071','3e800000-0000-4000-8000-000000000001','3e800000-0000-4000-8000-000000000061','Obra Casa','3e800000-0000-4000-8000-000000000011');
INSERT INTO public.pessoas(id,empresa_id,nome,primeiro_nome,sobrenome,email) VALUES ('3e800000-0000-4000-8000-000000000081','3e800000-0000-4000-8000-000000000001','Ana','Ana','Souza','ana@example.invalid');
SET LOCAL session_replication_role='origin';

CREATE FUNCTION pg_temp.humano() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims','{"sub":"3e800000-0000-4000-8000-000000000011","session_id":"3e800000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
$$;
CREATE FUNCTION pg_temp.preparar(acao text,id uuid,dados jsonb,chave int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.mcp_acao_preparar(acao,id,dados,jsonb_build_object(
    'empresa_id','3e800000-0000-4000-8000-000000000001','usuario_id','3e800000-0000-4000-8000-000000000011','client_id','3e800000-0000-4000-8000-000000000021',
    'chave_requisicao','3e800000-0000-4000-8000-'||lpad(chave::text,12,'0')),'3e800000-0000-4000-8000-000000000042');
$$;
CREATE FUNCTION pg_temp.confirmar(run uuid) RETURNS text LANGUAGE sql AS $$
  SELECT public.mcp_acao_confirmar(run,'3e800000-0000-4000-8000-000000000011','3e800000-0000-4000-8000-000000000021','3e800000-0000-4000-8000-000000000042')->>'status';
$$;
CREATE FUNCTION pg_temp.run_de(chave int) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type='mcp_acao' AND idempotency_key LIKE '%:%-'||lpad(chave::text,12,'0');
$$;
CREATE FUNCTION pg_temp.registro(chave int) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT (result->>'registro_id')::uuid FROM public.agent_runs WHERE id=pg_temp.run_de(chave);
$$;
-- Prepara e confirma como o conector; o limite de 5 é zerado para o roteiro caber num teste.
CREATE FUNCTION pg_temp.liberar() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$
  UPDATE public.agent_runs SET reviewed_at=now()-interval '1 hour' WHERE agent_type='mcp_acao' AND status='executed';
$$;
CREATE FUNCTION pg_temp.fazer(acao text,id uuid,dados jsonb,chave int) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.liberar();
  PERFORM pg_temp.preparar(acao,id,dados,chave);
  RETURN pg_temp.confirmar(pg_temp.run_de(chave));
END;
$$;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('cliente_criar',NULL,'{"nome":"Sem permissão"}',100)$$,'42501',NULL,'sem a permissão, nada');
RESET ROLE;
SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT ok(public.mcp_acao_definir_permissao('3e800000-0000-4000-8000-000000000021','clientes',true),'a pessoa liga Clientes');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('proposta_criar',NULL,'{"titulo":"P","tipo":"projeto"}',101)$$,'42501',NULL,'cada domínio tem a sua permissão');
RESET ROLE;
SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT public.mcp_acao_definir_permissao('3e800000-0000-4000-8000-000000000021',d,true) FROM unnest(ARRAY['propostas','disciplinas','obras','documentos','pessoas']) d;
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('cliente_criar',NULL,'{"nome":"X","cpf_cnpj":"1"}',102)$$,'22023',NULL,'documento pessoal fica fora');
SELECT throws_ok($$SELECT pg_temp.preparar('proposta_criar',NULL,'{"titulo":"P","tipo":"projeto","valor_proposto":10}',103)$$,'22023',NULL,'preço fica na Pilar');
SELECT throws_ok($$SELECT pg_temp.preparar('cliente_editar','3e800000-0000-4000-8000-000000000051','{"nome":"Meu"}',104)$$,'22023',NULL,'não edita cliente de outro escritório');
SELECT throws_ok($$SELECT pg_temp.preparar('proposta_criar',NULL,'{"titulo":"P","tipo":"projeto","cliente_id":"3e800000-0000-4000-8000-000000000051"}',105)$$,'22023',NULL,'não liga cliente de outro escritório');
SELECT is(pg_temp.preparar('cliente_criar',NULL,'{"nome":"Marta"}',110)->>'status','pending_review','prepara o cliente');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.clientes WHERE empresa_id='3e800000-0000-4000-8000-000000000001'),0,'preparar não grava');
SET LOCAL ROLE service_role;
SELECT is(pg_temp.confirmar(pg_temp.run_de(110)),'executed','confirmar grava');
SELECT is(pg_temp.fazer('cliente_editar',pg_temp.registro(110),'{"contato":"11999990000"}',111),'executed','edita o cliente');
SELECT is(pg_temp.fazer('proposta_criar',NULL,jsonb_build_object('titulo','Reforma','tipo','projeto','cliente_id',pg_temp.registro(110)),112),'executed','cria proposta');
SELECT is(pg_temp.fazer('proposta_editar',pg_temp.registro(112),'{"prazo_estimado_dias":30}',113),'executed','edita proposta');
SELECT is(pg_temp.fazer('proposta_retorno',NULL,jsonb_build_object('proposta_id',pg_temp.registro(112),'tipo','contato','canal','telefone','texto','Liguei'),114),'executed','registra retorno');
SELECT is(pg_temp.fazer('disciplina_criar',NULL,'{"projeto_id":"3e800000-0000-4000-8000-000000000061","nome":"Elétrica","prioridade":"Alta"}',115),'executed','cria disciplina');
SELECT is(pg_temp.fazer('disciplina_editar',pg_temp.registro(115),'{"status":"Em Andamento"}',116),'executed','muda status da disciplina');
SELECT is(pg_temp.fazer('cotacao_criar',NULL,'{"obra_id":"3e800000-0000-4000-8000-000000000071","descricao":"Cimento","tipo":"item","quantidade":10,"unidade":"sc"}',117),'executed','cria cotação');
SELECT is(pg_temp.fazer('cotacao_editar',pg_temp.registro(117),'{"quantidade":12}',118),'executed','edita cotação');
SELECT is(pg_temp.fazer('material_criar',NULL,'{"obra_id":"3e800000-0000-4000-8000-000000000071","nome":"Areia","unidade":"m3"}',119),'executed','cria material');
SELECT is(pg_temp.fazer('material_movimento',NULL,jsonb_build_object('obra_id','3e800000-0000-4000-8000-000000000071','obra_material_id',pg_temp.registro(119),'tipo','entrada','quantidade',3,'data','2026-12-29'),120),'executed','registra entrada');
SELECT is(pg_temp.fazer('diario_criar',NULL,'{"obra_id":"3e800000-0000-4000-8000-000000000071","data":"2026-12-29","clima":"nublado"}',121),'executed','abre o diário');
SELECT is(pg_temp.fazer('diario_editar',pg_temp.registro(121),'{"atividades":"Alvenaria"}',122),'executed','completa o diário');
SELECT is(pg_temp.fazer('impedimento_criar',NULL,jsonb_build_object('rdo_id',pg_temp.registro(121),'tipo','clima','descricao','Chuva'),123),'executed','registra impedimento');
SELECT is(pg_temp.fazer('obra_editar','3e800000-0000-4000-8000-000000000071','{"status":"em_andamento"}',124),'executed','muda a obra');
SELECT is(pg_temp.fazer('documento_criar',NULL,'{"projeto_id":"3e800000-0000-4000-8000-000000000061","codigo":"EL-01","titulo":"Planta"}',125),'executed','cadastra documento');
SELECT is(pg_temp.fazer('documento_editar',pg_temp.registro(125),'{"titulo":"Planta baixa"}',126),'executed','edita documento');
SELECT is(pg_temp.fazer('pessoa_editar','3e800000-0000-4000-8000-000000000081','{"cargo":"Engenheira"}',127),'executed','edita pessoa');
RESET ROLE;

SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_acao_desfazer(pg_temp.run_de(127))->>'status','desfeito','desfaz uma edição');
SELECT is(public.mcp_acao_desfazer(pg_temp.run_de(126))->>'status','desfeito','desfaz edição de documento');
SELECT is(public.mcp_acao_desfazer(pg_temp.run_de(123))->>'status','desfeito','desfaz criação sem lixeira');
SELECT throws_ok($$SELECT public.mcp_acao_desfazer(pg_temp.run_de(110))$$,'40001',NULL,'não desfaz o que mudou depois');
RESET ROLE;
SELECT is((SELECT cargo FROM public.pessoas WHERE id='3e800000-0000-4000-8000-000000000081'),NULL,'o cargo voltou');

SELECT pg_temp.humano();
SET LOCAL ROLE authenticated;
SELECT public.mcp_acao_definir_permissao('3e800000-0000-4000-8000-000000000021','clientes',false);
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('cliente_criar',NULL,'{"nome":"Depois"}',128)$$,'42501',NULL,'desligou, parou');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
