-- pgTAP: ata de projeto (SPEC 187). Sugestão com trecho literal, sem duplicar, só a coordenação cria.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(22);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a1870000-0000-0000-0000-0000000000a1', 'Empresa A 187', NULL, true, '{}'),
  ('a1870000-0000-0000-0000-0000000000b1', 'Empresa B 187', NULL, true, '{}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1870000-0000-0000-0000-000000000001', 'coord@a187.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1870000-0000-0000-0000-000000000002', 'colab@a187.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1870000-0000-0000-0000-000000000003', 'admin@b187.test', '{}', 'authenticated', 'authenticated', now());
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1870000-0000-0000-0000-000000000001', 'a1870000-0000-0000-0000-0000000000a1', 'Ana', 'Ribeiro', 'coord@a187.test', 'coordenador', true),
  ('a1870000-0000-0000-0000-000000000002', 'a1870000-0000-0000-0000-0000000000a1', 'Caio', 'Lima', 'colab@a187.test', 'user', true),
  ('a1870000-0000-0000-0000-000000000003', 'a1870000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b187.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.projetos (id, empresa_id, nome, status) VALUES
  ('a1870000-0000-0000-0000-0000000000c1', 'a1870000-0000-0000-0000-0000000000a1', 'Edifício', 'Planejamento'),
  ('a1870000-0000-0000-0000-0000000000c2', 'a1870000-0000-0000-0000-0000000000b1', 'De fora', 'Planejamento');
INSERT INTO public.projeto_disciplinas (id, projeto_id, nome, status) VALUES
  ('a1870000-0000-0000-0000-0000000000d1', 'a1870000-0000-0000-0000-0000000000c1', 'Hidráulico', 'Em Andamento'),
  ('a1870000-0000-0000-0000-0000000000d3', 'a1870000-0000-0000-0000-0000000000c2', 'De fora', 'Em Andamento');
SET LOCAL session_replication_role = 'origin';

SELECT pg_temp.como('a1870000-0000-0000-0000-000000000002');
SELECT set_config('role', 'authenticated', true);
SELECT throws_ok($$ SELECT public.ata_salvar('a1870000-0000-0000-0000-0000000000c1', 'Ata', '2026-11-25', ' ') $$, 'P0001', NULL, 'ata sem texto é recusada');
SELECT throws_ok($$ SELECT public.ata_salvar('a1870000-0000-0000-0000-0000000000c2', 'Ata', '2026-11-25', 'x') $$, '42501', NULL, 'projeto de outra empresa é recusado');
CREATE TEMP TABLE t AS SELECT public.ata_salvar('a1870000-0000-0000-0000-0000000000c1', 'Ata 08', '2026-11-25',
  'Shaft cruza a viga. Falta a cota do peitoril. Rever o forro. Aprovado o piso.') AS id;
GRANT SELECT ON t TO service_role;
SELECT throws_ok($$ SELECT public.ata_itens_gravar((SELECT id FROM t), '[]') $$, '42501', NULL, 'usuário não grava sugestão');

SELECT set_config('role', 'service_role', true);
CREATE TEMP TABLE itens AS SELECT '[
  {"tipo":"pendencia","titulo":"Shaft","trecho":"Shaft cruza a viga","prioridade":"alta","categoria":"interferencia",
   "disciplinas":["a1870000-0000-0000-0000-0000000000d1","a1870000-0000-0000-0000-0000000000d3"],"prazo":"2026-11-30"},
  {"tipo":"pendencia","titulo":"Peitoril","trecho":"Falta a cota do peitoril","prioridade":"media","categoria":"graficacao"},
  {"tipo":"pendencia","titulo":"Forro","trecho":"Rever o forro","prioridade":"media","categoria":"definicao"},
  {"tipo":"decisao","titulo":"Piso","trecho":"Aprovado o piso"},
  {"tipo":"pendencia","titulo":"Inventada","trecho":"A laje fissurou"}]'::jsonb AS j;
SELECT is(public.ata_itens_gravar((SELECT id FROM t), (SELECT j FROM itens)), 4, 'grava só o que tem trecho na ata');
SELECT is((SELECT array_to_string(disciplinas, ',') FROM public.projeto_ata_itens WHERE titulo = 'Shaft'), 'a1870000-0000-0000-0000-0000000000d1', 'disciplina de outro projeto cai fora');
SELECT isnt((SELECT analisada_em FROM public.projeto_atas WHERE id = (SELECT id FROM t)), NULL, 'marca a análise');

SELECT set_config('role', 'authenticated', true);
SELECT throws_ok($$ SELECT public.ata_item_decidir((SELECT id FROM public.projeto_ata_itens WHERE titulo = 'Forro'), 'rejeitar') $$, '42501', NULL, 'quem não coordena não decide');
SELECT throws_ok($$ SELECT public.ata_excluir((SELECT id FROM t)) $$, '42501', NULL, 'quem não coordena não apaga');
SELECT throws_ok($$ UPDATE public.projeto_ata_itens SET situacao = 'criada' $$, '42501', NULL, 'não escreve direto');

SELECT pg_temp.como('a1870000-0000-0000-0000-000000000001');
CREATE TEMP TABLE ap AS SELECT public.ata_item_decidir((SELECT id FROM public.projeto_ata_itens WHERE titulo = 'Shaft'), 'criar',
  '{"titulo":"Shaft cruza a viga V12","prioridade":"alta","disciplinas":["a1870000-0000-0000-0000-0000000000d1"]}') AS id;
SELECT is((SELECT titulo FROM public.apontamentos WHERE id = (SELECT id FROM ap) AND ata_id = (SELECT id FROM t)), 'Shaft cruza a viga V12', 'cria o apontamento ligado à ata');
SELECT is((SELECT detalhe || '|' || comentario FROM public.apontamento_eventos WHERE apontamento_id = (SELECT id FROM ap)), 'ata: Ata 08|Shaft cruza a viga', 'histórico guarda o trecho');
SELECT throws_ok($$ SELECT public.ata_item_decidir((SELECT id FROM public.projeto_ata_itens WHERE titulo = 'Shaft'), 'rejeitar') $$, 'P0001', NULL, 'não decide duas vezes');
SELECT is(public.ata_item_decidir((SELECT id FROM public.projeto_ata_itens WHERE titulo = 'Peitoril'), 'vincular', NULL, (SELECT id FROM ap)), (SELECT id FROM ap), 'vincula ao que já existe');
SELECT throws_ok($$ SELECT public.ata_item_decidir((SELECT id FROM public.projeto_ata_itens WHERE titulo = 'Forro'), 'vincular', NULL, gen_random_uuid()) $$, '42501', NULL, 'vínculo inexistente é recusado');
SELECT is(public.ata_item_decidir((SELECT id FROM public.projeto_ata_itens WHERE titulo = 'Forro'), 'rejeitar'), NULL, 'rejeita');
SELECT throws_ok($$ SELECT public.ata_item_decidir((SELECT id FROM public.projeto_ata_itens WHERE titulo = 'Piso'), 'criar', '{}') $$, '42501', NULL, 'decisão não vira apontamento');

SELECT set_config('role', 'service_role', true);
SELECT is(public.ata_itens_gravar((SELECT id FROM t), (SELECT j FROM itens)), 1, 'analisar de novo só refaz o que não foi decidido');
SELECT is((SELECT count(*)::int FROM public.projeto_ata_itens WHERE ata_id = (SELECT id FROM t)), 4, 'sem duplicar');

SELECT set_config('role', 'authenticated', true);
SELECT pg_temp.como('a1870000-0000-0000-0000-000000000003');
SELECT is((SELECT count(*)::int FROM public.projeto_atas) + (SELECT count(*)::int FROM public.projeto_ata_itens), 0, 'outra empresa não vê');
SELECT throws_ok($$ SELECT public.ata_excluir((SELECT id FROM t)) $$, '42501', NULL, 'outra empresa não apaga');

SELECT pg_temp.como('a1870000-0000-0000-0000-000000000001');
SELECT public.ata_excluir((SELECT id FROM t));
SELECT is((SELECT count(*)::int FROM public.projeto_ata_itens), 0, 'apagar a ata leva as sugestões');
SELECT is((SELECT ata_id FROM public.apontamentos WHERE id = (SELECT id FROM ap)), NULL, 'o apontamento continua');

SELECT * FROM finish();
ROLLBACK;
