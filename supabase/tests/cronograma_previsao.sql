-- pgTAP: linha de base da disciplina e previsão que leva as dependentes (SPEC 182).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(12);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a1820000-0000-0000-0000-0000000000a1', 'Empresa A 182', NULL, true, '{"projetos": true}'),
  ('a1820000-0000-0000-0000-0000000000b1', 'Empresa B 182', NULL, true, '{"projetos": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1820000-0000-0000-0000-000000000001', 'admin@a182.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1820000-0000-0000-0000-000000000003', 'admin@b182.test', '{}', 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1820000-0000-0000-0000-000000000001', 'a1820000-0000-0000-0000-0000000000a1', 'Dev', 'Local', 'admin@a182.test', 'admin', true),
  ('a1820000-0000-0000-0000-000000000003', 'a1820000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b182.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('a1820000-0000-0000-0000-00000000c001', 'a1820000-0000-0000-0000-0000000000a1', 'Cliente 182');
INSERT INTO public.projetos (id, empresa_id, cliente_id, nome, status, data_inicio, data_previsao) VALUES
  ('a1820000-0000-0000-0000-00000000f001', 'a1820000-0000-0000-0000-0000000000a1', 'a1820000-0000-0000-0000-00000000c001', 'Projeto 182', 'Planejamento', '2027-01-04', '2027-03-31'),
  ('a1820000-0000-0000-0000-00000000f002', 'a1820000-0000-0000-0000-0000000000a1', 'a1820000-0000-0000-0000-00000000c001', 'Outro projeto', 'Planejamento', '2027-01-04', '2027-03-31');
INSERT INTO public.projeto_disciplinas (id, projeto_id, nome, status, data_inicio, data_fim, ordem_etapa) VALUES
  ('a1820000-0000-0000-0000-00000000d001', 'a1820000-0000-0000-0000-00000000f001', 'Elétrico', 'Em Andamento', '2027-01-04', '2027-01-29', 1),
  ('a1820000-0000-0000-0000-00000000d002', 'a1820000-0000-0000-0000-00000000f001', 'Compatibilização', 'Não Iniciado', '2027-02-01', '2027-02-12', 2),
  ('a1820000-0000-0000-0000-00000000d003', 'a1820000-0000-0000-0000-00000000f002', 'De outro projeto', 'Não Iniciado', '2027-02-01', '2027-02-12', 1);

CREATE FUNCTION pg_temp.datas(p_id text) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws(' ', data_inicio, data_fim, data_fim_base) FROM public.projeto_disciplinas
  WHERE id = ('a1820000-0000-0000-0000-00000000' || p_id)::uuid;
$$;

SELECT is(pg_temp.datas('d001'), '2027-01-04 2027-01-29 2027-01-29', 'base nasce igual à previsão');
UPDATE public.projeto_disciplinas SET data_fim = '2027-02-03' WHERE id = 'a1820000-0000-0000-0000-00000000d001';
SELECT is(pg_temp.datas('d001'), '2027-01-04 2027-02-03 2027-02-03', 'em planejamento a base acompanha');
UPDATE public.projetos SET status = 'Em andamento' WHERE id = 'a1820000-0000-0000-0000-00000000f001';
UPDATE public.projeto_disciplinas SET data_fim = '2027-02-05' WHERE id = 'a1820000-0000-0000-0000-00000000d001';
SELECT is(pg_temp.datas('d001'), '2027-01-04 2027-02-05 2027-02-03', 'em andamento a base congela');
UPDATE public.projeto_disciplinas SET data_fim_base = '2030-01-01' WHERE id = 'a1820000-0000-0000-0000-00000000d001';
SELECT is(pg_temp.datas('d001'), '2027-01-04 2027-02-05 2027-02-03', 'ninguém reescreve a base na mão');

INSERT INTO public.disciplina_confirmacoes (id, empresa_id, projeto_id, disciplina_id, origem, resposta, previsao, previsao_anterior, respondido_em, respondido_por) VALUES
  ('a1820000-0000-0000-0000-00000000e001', 'a1820000-0000-0000-0000-0000000000a1', 'a1820000-0000-0000-0000-00000000f001', 'a1820000-0000-0000-0000-00000000d001', 'pessoa', 'em_andamento', '2027-02-12', '2027-02-05', now(), 'a1820000-0000-0000-0000-000000000001');

SET LOCAL ROLE authenticated;
SELECT pg_temp.como('a1820000-0000-0000-0000-000000000003');
SELECT throws_ok($$SELECT public.disciplina_previsao_aplicar('a1820000-0000-0000-0000-00000000e001')$$, '42501', NULL, 'outra empresa não aplica');
SELECT pg_temp.como('a1820000-0000-0000-0000-000000000001');
SELECT throws_ok($$SELECT public.disciplina_previsao_aplicar('a1820000-0000-0000-0000-00000000e001',
  '[{"id":"a1820000-0000-0000-0000-00000000d003","inicio":"2027-02-15","fim":"2027-02-26"}]')$$, '22023', NULL, 'disciplina de outro projeto é recusada');
SELECT throws_ok($$SELECT public.disciplina_previsao_aplicar('a1820000-0000-0000-0000-00000000e001',
  '[{"id":"a1820000-0000-0000-0000-00000000d002","inicio":"2027-02-26","fim":"2027-02-15"}]')$$, '22023', NULL, 'início depois do fim é recusado');
SELECT is(pg_temp.datas('d001'), '2027-01-04 2027-02-05 2027-02-03', 'recusa não deixa nada pela metade');
SELECT lives_ok($$SELECT public.disciplina_previsao_aplicar('a1820000-0000-0000-0000-00000000e001',
  '[{"id":"a1820000-0000-0000-0000-00000000d002","inicio":"2027-02-15","fim":"2027-02-26"}]')$$, 'aplica com a dependente');
SELECT is(pg_temp.datas('d001'), '2027-01-04 2027-02-12 2027-02-03', 'a disciplina recebe a previsão e guarda a base');
SELECT is(pg_temp.datas('d002'), '2027-02-15 2027-02-26 2027-02-12', 'a dependente é reprogramada junto');
SELECT is((SELECT data_previsao FROM public.projetos WHERE id = 'a1820000-0000-0000-0000-00000000f001'), '2027-03-31'::date, 'o prazo do projeto não muda');

SELECT * FROM finish();
ROLLBACK;
