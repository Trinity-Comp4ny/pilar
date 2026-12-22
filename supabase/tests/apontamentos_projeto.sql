-- pgTAP: apontamentos do projeto (SPEC 186). Numeração, transições, quem valida, histórico, cobrança e isolamento.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(27);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a1860000-0000-0000-0000-0000000000a1', 'Empresa A 186', NULL, true, '{}'),
  ('a1860000-0000-0000-0000-0000000000b1', 'Empresa B 186', NULL, true, '{}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1860000-0000-0000-0000-000000000001', 'coord@a186.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1860000-0000-0000-0000-000000000002', 'colab@a186.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1860000-0000-0000-0000-000000000003', 'admin@b186.test', '{}', 'authenticated', 'authenticated', now());
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1860000-0000-0000-0000-000000000001', 'a1860000-0000-0000-0000-0000000000a1', 'Ana', 'Ribeiro', 'coord@a186.test', 'coordenador', true),
  ('a1860000-0000-0000-0000-000000000002', 'a1860000-0000-0000-0000-0000000000a1', 'Caio', 'Lima', 'colab@a186.test', 'user', true),
  ('a1860000-0000-0000-0000-000000000003', 'a1860000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b186.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role,
  first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name;
INSERT INTO public.pessoas (id, empresa_id, nome, primeiro_nome, sobrenome, email, profile_id) VALUES
  ('a1860000-0000-0000-0000-0000000000f1', 'a1860000-0000-0000-0000-0000000000a1', 'Caio Lima', 'Caio', 'Lima', 'colab@a186.test', 'a1860000-0000-0000-0000-000000000002'),
  ('a1860000-0000-0000-0000-0000000000f2', 'a1860000-0000-0000-0000-0000000000b1', 'De fora', 'De', 'Fora', 'fora@b186.test', NULL);
INSERT INTO public.projetos (id, empresa_id, nome, status) VALUES
  ('a1860000-0000-0000-0000-0000000000c1', 'a1860000-0000-0000-0000-0000000000a1', 'Edifício', 'Planejamento'),
  ('a1860000-0000-0000-0000-0000000000c2', 'a1860000-0000-0000-0000-0000000000b1', 'De fora', 'Planejamento');
INSERT INTO public.projeto_disciplinas (id, projeto_id, nome, status) VALUES
  ('a1860000-0000-0000-0000-0000000000d1', 'a1860000-0000-0000-0000-0000000000c1', 'Hidráulico', 'Em Andamento'),
  ('a1860000-0000-0000-0000-0000000000d2', 'a1860000-0000-0000-0000-0000000000c1', 'Estrutural', 'Em Andamento'),
  ('a1860000-0000-0000-0000-0000000000d3', 'a1860000-0000-0000-0000-0000000000c2', 'De fora', 'Planejamento');
SET LOCAL session_replication_role = 'origin';

SELECT pg_temp.como('a1860000-0000-0000-0000-000000000001');
SELECT set_config('role', 'authenticated', true);

SELECT throws_ok($$ SELECT public.apontamento_salvar('a1860000-0000-0000-0000-0000000000c1', '{"titulo":" ","disciplinas":["a1860000-0000-0000-0000-0000000000d1"]}') $$,
  'P0001', NULL, 'título vazio é recusado');
SELECT throws_ok($$ SELECT public.apontamento_salvar('a1860000-0000-0000-0000-0000000000c1', '{"titulo":"X","disciplinas":[]}') $$,
  'P0001', NULL, 'sem disciplina é recusado');
SELECT throws_ok($$ SELECT public.apontamento_salvar('a1860000-0000-0000-0000-0000000000c1', '{"titulo":"X","disciplinas":["a1860000-0000-0000-0000-0000000000d3"]}') $$,
  '42501', NULL, 'disciplina de outro projeto é recusada');
SELECT throws_ok($$ SELECT public.apontamento_salvar('a1860000-0000-0000-0000-0000000000c1', '{"titulo":"X","disciplinas":["a1860000-0000-0000-0000-0000000000d1"],"responsavel_id":"a1860000-0000-0000-0000-0000000000f2"}') $$,
  '42501', NULL, 'responsável de outra empresa é recusado');

CREATE TEMP TABLE t AS SELECT public.apontamento_salvar('a1860000-0000-0000-0000-0000000000c1',
  jsonb_build_object('titulo', 'Shaft cruza a viga', 'prioridade', 'alta', 'prazo', '2026-01-10',
    'responsavel_id', 'a1860000-0000-0000-0000-0000000000f1',
    'disciplinas', '["a1860000-0000-0000-0000-0000000000d1","a1860000-0000-0000-0000-0000000000d2"]'::jsonb)) AS id;
SELECT public.apontamento_salvar('a1860000-0000-0000-0000-0000000000c1', '{"titulo":"Segundo","disciplinas":["a1860000-0000-0000-0000-0000000000d1"]}');
SELECT is((SELECT string_agg(numero || ':' || titulo, ',' ORDER BY numero) FROM public.apontamentos), '1:Shaft cruza a viga,2:Segundo', 'numera por projeto');
SELECT is((SELECT count(*)::int FROM public.apontamento_disciplinas WHERE apontamento_id = (SELECT id FROM t)), 2, 'guarda as disciplinas');
SELECT throws_ok($$ INSERT INTO public.apontamentos (empresa_id, projeto_id, numero, titulo) VALUES ('a1860000-0000-0000-0000-0000000000a1', 'a1860000-0000-0000-0000-0000000000c1', 9, 'direto') $$,
  '42501', NULL, 'não escreve direto na tabela');
SELECT throws_ok($$ DELETE FROM public.apontamento_eventos $$, '42501', NULL, 'histórico não se apaga');

SELECT is(public.apontamentos_cobrar('a1860000-0000-0000-0000-0000000000c1'), 1, 'cobra só o vencido com responsável');
SELECT is(public.apontamentos_cobrar('a1860000-0000-0000-0000-0000000000c1'), 0, 'não cobra duas vezes no dia');

SELECT pg_temp.como('a1860000-0000-0000-0000-000000000002');
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE tipo LIKE 'apontamento_%'), 2, 'responsável recebeu a atribuição e a cobrança');
SELECT throws_ok($$ SELECT public.apontamentos_cobrar('a1860000-0000-0000-0000-0000000000c1') $$, '42501', NULL, 'quem não coordena não cobra');
SELECT is(public.apontamento_mover((SELECT id FROM t), 'analisar'), 'em_analise', 'passa para análise');
SELECT is(public.apontamento_mover((SELECT id FROM t), 'iniciar'), 'em_correcao', 'inicia a correção');
SELECT is(public.apontamento_mover((SELECT id FROM t), 'responder', NULL, 'a1860000-0000-0000-0000-0000000000d1'), 'em_correcao', 'uma parte só não vai para validação');
SELECT is(public.apontamento_mover((SELECT id FROM t), 'responder', 'Desviei o tubo', 'a1860000-0000-0000-0000-0000000000d2'), 'aguardando_validacao', 'todas as partes vão para validação');
SELECT throws_ok($$ SELECT public.apontamento_mover((SELECT id FROM t), 'validar') $$, '42501', NULL, 'quem não coordena não valida');

SELECT pg_temp.como('a1860000-0000-0000-0000-000000000001');
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE titulo = 'Apontamento para validar'), 1, 'coordenação foi avisada');
SELECT throws_ok($$ SELECT public.apontamento_mover((SELECT id FROM t), 'devolver') $$, 'P0001', NULL, 'devolver pede motivo');
SELECT is(public.apontamento_mover((SELECT id FROM t), 'devolver', 'Falta o corte'), 'em_correcao', 'devolve com motivo');
SELECT is((SELECT count(*)::int FROM public.apontamento_disciplinas WHERE apontamento_id = (SELECT id FROM t) AND respondida_em IS NOT NULL), 0, 'devolver zera as partes');
SELECT public.apontamento_mover((SELECT id FROM t), 'responder');
SELECT is(public.apontamento_mover((SELECT id FROM t), 'validar'), 'resolvido', 'coordenação resolve');
SELECT throws_ok($$ SELECT public.apontamento_salvar('a1860000-0000-0000-0000-0000000000c1', '{"titulo":"Y","disciplinas":["a1860000-0000-0000-0000-0000000000d1"]}', (SELECT id FROM t)) $$,
  'P0001', NULL, 'resolvido não se edita');
SELECT is(public.apontamento_mover((SELECT id FROM t), 'reabrir', 'Voltou a cruzar'), 'reaberto', 'reabre com motivo');
SELECT is((SELECT string_agg(acao, ',' ORDER BY criado_em) FROM public.apontamento_eventos WHERE apontamento_id = (SELECT id FROM t)),
  'criou,cobrou,analisar,iniciar,responder,responder,devolver,responder,validar,reabrir', 'histórico completo');

SELECT pg_temp.como('a1860000-0000-0000-0000-000000000003');
SELECT is((SELECT count(*)::int FROM public.apontamentos) + (SELECT count(*)::int FROM public.apontamento_eventos), 0, 'outra empresa não vê nada');
SELECT throws_ok($$ SELECT public.apontamento_mover((SELECT id FROM t), 'comentar', 'oi') $$, '42501', NULL, 'outra empresa não move');

SELECT * FROM finish();
ROLLBACK;
