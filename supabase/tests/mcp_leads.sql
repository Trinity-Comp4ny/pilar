-- MCP: criar e mover lead só com permissão e confirmação, no próprio escritório, com desfazer.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(14);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features) VALUES
 ('2d700000-0000-4000-8000-000000000001','Lead A',NULL,true,'{"leads":true}'),
 ('2d700000-0000-4000-8000-000000000002','Lead B',NULL,true,'{"leads":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('2d700000-0000-4000-8000-000000000011','lead-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('2d700000-0000-4000-8000-000000000011','2d700000-0000-4000-8000-000000000001','Lead','A','lead-a@example.invalid','admin',true);
INSERT INTO auth.oauth_clients(id,registration_type,redirect_uris,grant_types,client_type,token_endpoint_auth_method) VALUES
 ('2d700000-0000-4000-8000-000000000021','dynamic','https://example.invalid/a','authorization_code,refresh_token','public','none');
INSERT INTO auth.oauth_consents(id,user_id,client_id,scopes,granted_at) VALUES
 ('2d700000-0000-4000-8000-000000000031','2d700000-0000-4000-8000-000000000011','2d700000-0000-4000-8000-000000000021','openid',now()-interval '1 hour');
INSERT INTO auth.sessions(id,user_id,oauth_client_id,created_at,updated_at) VALUES
 ('2d700000-0000-4000-8000-000000000041','2d700000-0000-4000-8000-000000000011',NULL,now(),now()),
 ('2d700000-0000-4000-8000-000000000042','2d700000-0000-4000-8000-000000000011','2d700000-0000-4000-8000-000000000021',now(),now());
INSERT INTO public.lead_etapas(id,empresa_id,nome,ordem,bucket) VALUES
 ('2d700000-0000-4000-8000-000000000051','2d700000-0000-4000-8000-000000000001','Novo',0,'Novo'),
 ('2d700000-0000-4000-8000-000000000052','2d700000-0000-4000-8000-000000000001','Visita',1,'Em contato'),
 ('2d700000-0000-4000-8000-000000000053','2d700000-0000-4000-8000-000000000001','Ganho',2,'Ganho');
INSERT INTO public.leads(id,empresa_id,nome,status) VALUES
 ('2d700000-0000-4000-8000-000000000061','2d700000-0000-4000-8000-000000000002','Alheio','Novo');
SET LOCAL session_replication_role='origin';

SELECT set_config('request.jwt.claims','{"sub":"2d700000-0000-4000-8000-000000000011","session_id":"2d700000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);

CREATE FUNCTION pg_temp.preparar(extra jsonb,chave text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.mcp_lead_preparar(jsonb_build_object(
    'empresa_id','2d700000-0000-4000-8000-000000000001','usuario_id','2d700000-0000-4000-8000-000000000011',
    'client_id','2d700000-0000-4000-8000-000000000021',
    'chave_requisicao','2d700000-0000-4000-8000-0000000000'||chave)||extra,
    '2d700000-0000-4000-8000-000000000042');
$$;
CREATE FUNCTION pg_temp.confirmar(run uuid) RETURNS text LANGUAGE sql AS $$
  SELECT public.mcp_lead_confirmar(run,'2d700000-0000-4000-8000-000000000011',
    '2d700000-0000-4000-8000-000000000021','2d700000-0000-4000-8000-000000000042')->>'status';
$$;
CREATE FUNCTION pg_temp.run_de(chave text) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM public.agent_runs WHERE agent_type='mcp_lead'
    AND idempotency_key LIKE '%:2d700000-0000-4000-8000-0000000000'||chave;
$$;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('{"nome":"Sem permissão"}','81')$$,'42501',NULL,'sem a permissão Leads, nada');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT ok(public.mcp_leads_definir_permissao('2d700000-0000-4000-8000-000000000021',true),'a pessoa liga Leads');
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('{"lead_id":"2d700000-0000-4000-8000-000000000061","etapa":"Visita"}','82')$$,
  '22023',NULL,'não mexe no lead de outro escritório');
SELECT is(pg_temp.preparar('{"nome":"Marta","etapa":"Ganho"}','83')->>'status','etapa_indefinida','Ganho fica na Pilar');
SELECT is(pg_temp.preparar('{"nome":"Marta","empresa_lead":"Obra Marta","origem":"Indicação"}','84')->>'status','pending_review','prepara a criação');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.leads WHERE empresa_id='2d700000-0000-4000-8000-000000000001'),0,'preparar não cria nada');
SET LOCAL ROLE service_role;
SELECT is(pg_temp.confirmar(pg_temp.run_de('84')),'executed','confirmar cria');
RESET ROLE;
SELECT results_eq($$SELECT nome,status,etapa_id::text FROM public.leads WHERE empresa_id='2d700000-0000-4000-8000-000000000001'$$,
  $$VALUES ('Marta','Novo','2d700000-0000-4000-8000-000000000051')$$,'um lead, na primeira etapa');

SET LOCAL ROLE service_role;
SELECT is(pg_temp.preparar(jsonb_build_object('lead_id',(SELECT result->>'lead_id' FROM public.agent_runs WHERE id=pg_temp.run_de('84')),
  'etapa','visita'),'85')->>'status','pending_review','prepara a mudança de etapa');
SELECT is(pg_temp.confirmar(pg_temp.run_de('85')),'executed','confirmar move');
RESET ROLE;
SELECT is((SELECT status FROM public.leads WHERE empresa_id='2d700000-0000-4000-8000-000000000001'),'Em contato','o status segue a etapa');

SELECT set_config('request.jwt.claims','{"sub":"2d700000-0000-4000-8000-000000000011","session_id":"2d700000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.mcp_lead_desfazer(pg_temp.run_de('85'))->>'status','desfeito','a pessoa desfaz na Pilar');
RESET ROLE;
SELECT is((SELECT etapa_id::text FROM public.leads WHERE empresa_id='2d700000-0000-4000-8000-000000000001'),
  '2d700000-0000-4000-8000-000000000051','volta para a etapa anterior');

SET LOCAL ROLE authenticated;
SELECT public.mcp_leads_definir_permissao('2d700000-0000-4000-8000-000000000021',false);
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT throws_ok($$SELECT pg_temp.preparar('{"nome":"Depois"}','86')$$,'42501',NULL,'desligou, parou');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
