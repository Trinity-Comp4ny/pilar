-- pgTAP: SPEC 220, etapa marcada num ambiente da planta: RPC, autoria e isolamento por empresa.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(12);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000022011', 'Empresa Comodo A', NULL, TRUE, '{"obras": true}'::jsonb),
  ('00000000-0000-0000-0000-000000022012', 'Empresa Comodo B', NULL, TRUE, '{"obras": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('22010000-0000-0000-0000-00000000000a', 'user-a-comodo@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('22010000-0000-0000-0000-00000000000b', 'user-b-comodo@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('22010000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000022011', 'A', 'Comodo', 'user-a-comodo@test.com', 'admin', TRUE),
  ('22010000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000022012', 'B', 'Comodo', 'user-b-comodo@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, empresa_id = EXCLUDED.empresa_id;
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.obras (id, empresa_id, nome, created_by) VALUES
  ('22010000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000022011', 'Obra A Comodo',
   '22010000-0000-0000-0000-00000000000a');

CREATE OR REPLACE FUNCTION pg_temp.como(p_user uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.como('22010000-0000-0000-0000-00000000000a');

CREATE OR REPLACE FUNCTION pg_temp.marcar(p_x numeric, p_etapa text, p_situacao text) RETURNS uuid LANGUAGE sql AS $$
  SELECT public.rpc_obra_ambiente_marcar('22010000-0000-0000-0000-0000000000b1', 'térreo', 'Cozinha', p_x, 2, p_etapa, p_situacao);
$$;

SELECT lives_ok($$ SELECT pg_temp.marcar(1, 'alvenaria', 'em_execucao') $$, 'marca a etapa de um ambiente ainda não guardado');
SELECT lives_ok($$ SELECT pg_temp.marcar(1.4, 'alvenaria', 'pronta') $$, 'a leitura moveu o ambiente um pouco: é o mesmo');
SELECT is((SELECT count(*)::int FROM public.obra_planta_ambiente), 1, 'não cria o ambiente duas vezes');
SELECT is((SELECT string_agg(etapa || ':' || situacao, ',') FROM public.obra_ambiente_etapa), 'alvenaria:pronta',
  'uma linha por etapa, com a última situação');
SELECT is((SELECT atualizado_por FROM public.obra_ambiente_etapa), '22010000-0000-0000-0000-00000000000a'::uuid,
  'guarda quem marcou');
SELECT lives_ok($$ SELECT pg_temp.marcar(9, 'pintura', 'a_fazer') $$, 'mesmo nome longe dali é outro ambiente');
SELECT is((SELECT count(*)::int FROM public.obra_planta_ambiente), 2, 'os dois ficam guardados');
SELECT throws_ok($$ SELECT pg_temp.marcar(1, 'telhado', 'pronta') $$, '23514', NULL, 'etapa fora da lista é recusada');
SELECT throws_ok($$ UPDATE public.obra_ambiente_etapa SET atualizado_por = NULL $$, '42501', NULL, 'autoria não é editável');

SELECT pg_temp.como('22010000-0000-0000-0000-00000000000b');

SELECT is((SELECT count(*)::int FROM public.obra_ambiente_etapa), 0, 'outra empresa não vê');
SELECT throws_ok($$ SELECT pg_temp.marcar(1, 'alvenaria', 'a_fazer') $$, '42501', NULL, 'outra empresa não marca na obra alheia');
UPDATE public.obra_ambiente_etapa SET situacao = 'a_fazer';

RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.obra_ambiente_etapa WHERE situacao = 'pronta'), 1, 'outra empresa não altera');

SELECT * FROM finish();
ROLLBACK;
