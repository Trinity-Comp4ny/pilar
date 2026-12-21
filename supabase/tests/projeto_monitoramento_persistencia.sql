BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(16);
SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed,features)
VALUES ('a1500000-0000-4000-8000-000000000001','Monitor A',NULL,true,'{"projetos":true}');
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
VALUES ('a1500000-0000-4000-8000-000000000011','monitor-a@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed)
VALUES ('a1500000-0000-4000-8000-000000000011','a1500000-0000-4000-8000-000000000001','Monitor','A','monitor-a@example.invalid','admin',true);
INSERT INTO auth.sessions(id,user_id,created_at,updated_at)
VALUES ('a1500000-0000-4000-8000-000000000041','a1500000-0000-4000-8000-000000000011',now(),now());
INSERT INTO public.projetos(id,empresa_id,nome,status)
VALUES ('a1500000-0000-4000-8000-000000000021','a1500000-0000-4000-8000-000000000001','Demo','Em andamento');
INSERT INTO public.google_drive_conexoes(empresa_id,google_email,refresh_token_cifrado,pasta_raiz_id)
VALUES ('a1500000-0000-4000-8000-000000000001','monitor@example.invalid','synthetic','root-test');
INSERT INTO public.drive_pastas(id,empresa_id,projeto_id,pasta_id,nome)
VALUES ('a1500000-0000-4000-8000-000000000031','a1500000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000021','folder-test','Demo');
SET LOCAL session_replication_role = 'origin';
SELECT set_config('request.jwt.claims','{"sub":"a1500000-0000-4000-8000-000000000011","session_id":"a1500000-0000-4000-8000-000000000041","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
SELECT is(public.projeto_monitoramento_status('drive','a1500000-0000-4000-8000-000000000031')->>'ativo','false','opt-in desligado por padrão');
SELECT is(public.projeto_monitoramento_configurar('drive','a1500000-0000-4000-8000-000000000031',true),true,'consentimento humano');
SELECT is(public.projeto_monitoramento_status('drive','a1500000-0000-4000-8000-000000000031')->>'ativo','true','monitor ativo');
SELECT ok(NOT has_function_privilege('authenticated','public.projeto_monitoramento_reivindicar()','EXECUTE'),'claim privado');
SELECT ok(NOT has_function_privilege('authenticated','public.projeto_monitoramento_registrar(uuid,uuid,text,jsonb)','EXECUTE'),'registro privado');
SELECT throws_ok($$SELECT * FROM seguranca.projeto_monitoramentos$$,'42501',NULL,'baseline privado');
RESET ROLE;
CREATE TEMP TABLE monitor_job AS SELECT a AS job FROM jsonb_array_elements(public.projeto_monitoramento_reivindicar()) a
WHERE a->>'empresa_id'='a1500000-0000-4000-8000-000000000001';
SELECT is((SELECT count(*)::int FROM monitor_job),1,'claim único');
SELECT is((SELECT count(*)::int FROM jsonb_array_elements(public.projeto_monitoramento_reivindicar()) a WHERE a->>'empresa_id'='a1500000-0000-4000-8000-000000000001'),0,'lease exclusivo');
SELECT is(public.projeto_monitoramento_registrar((job->>'id')::uuid,(job->>'lease')::uuid,'ok',jsonb_build_array(jsonb_build_object('id',repeat('a',64),'fingerprint',repeat('b',64)))),true,'baseline inicial') FROM monitor_job;
SELECT is((SELECT count(*)::int FROM seguranca.projeto_monitoramento_eventos WHERE empresa_id='a1500000-0000-4000-8000-000000000001'),0,'baseline inicial sem alerta');
UPDATE seguranca.projeto_monitoramentos SET proxima_execucao=now() WHERE empresa_id='a1500000-0000-4000-8000-000000000001';
TRUNCATE monitor_job;
INSERT INTO monitor_job SELECT a FROM jsonb_array_elements(public.projeto_monitoramento_reivindicar()) a WHERE a->>'empresa_id'='a1500000-0000-4000-8000-000000000001';
SELECT is(public.projeto_monitoramento_registrar((job->>'id')::uuid,(job->>'lease')::uuid,'ok',jsonb_build_array(jsonb_build_object('id',repeat('a',64),'fingerprint',repeat('c',64)),jsonb_build_object('id',repeat('d',64),'fingerprint',repeat('e',64)))),true,'mudanças registradas') FROM monitor_job;
SELECT is((SELECT novos+alterados FROM seguranca.projeto_monitoramento_eventos WHERE empresa_id='a1500000-0000-4000-8000-000000000001'),2,'mudanças agregadas');
SELECT is(public.projeto_monitoramento_registrar((job->>'id')::uuid,(job->>'lease')::uuid,'ok','[]'),false,'lease antigo recusado') FROM monitor_job;
SELECT is((SELECT count(*)::int FROM public.agente_pendencias_detectar('a1500000-0000-4000-8000-000000000001') WHERE tipo='arquivo_externo_alterado'),1,'evento na central');
UPDATE seguranca.projeto_monitoramentos SET proxima_execucao=now() WHERE empresa_id='a1500000-0000-4000-8000-000000000001';
TRUNCATE monitor_job;
INSERT INTO monitor_job SELECT a FROM jsonb_array_elements(public.projeto_monitoramento_reivindicar()) a WHERE a->>'empresa_id'='a1500000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(public.projeto_monitoramento_configurar('drive','a1500000-0000-4000-8000-000000000031',false),false,'revogação');
RESET ROLE;
SELECT is(public.projeto_monitoramento_registrar((job->>'id')::uuid,(job->>'lease')::uuid,'ok','[]'),false,'revogação invalida trabalho em andamento') FROM monitor_job;
SELECT * FROM finish();
ROLLBACK;
