-- pgTAP: uso e junção de categorias e centros de custo (SPEC 197; migration 20261269000000).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(16);
CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas (id, nome, onboarding_completed, features) VALUES
  ('a1940000-0000-0000-0000-0000000000a1', 'Empresa A 194', true, '{}'),
  ('a1940000-0000-0000-0000-0000000000b1', 'Empresa B 194', true, '{}');
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1940000-0000-0000-0000-000000000001', 'adm@a194.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1940000-0000-0000-0000-000000000002', 'user@a194.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1940000-0000-0000-0000-000000000003', 'adm@b194.test', '{}', 'authenticated', 'authenticated', now());
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1940000-0000-0000-0000-000000000001', 'a1940000-0000-0000-0000-0000000000a1', 'Ana', 'R', 'adm@a194.test', 'admin', true),
  ('a1940000-0000-0000-0000-000000000002', 'a1940000-0000-0000-0000-0000000000a1', 'Caio', 'T', 'user@a194.test', 'user', true),
  ('a1940000-0000-0000-0000-000000000003', 'a1940000-0000-0000-0000-0000000000b1', 'Bia', 'S', 'adm@b194.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.categorias_financeiras (id, empresa_id, nome, tipo) VALUES
  ('a1940000-0000-0000-0000-0000000000c1', 'a1940000-0000-0000-0000-0000000000a1', 'Software', 'Despesa'),
  ('a1940000-0000-0000-0000-0000000000c2', 'a1940000-0000-0000-0000-0000000000a1', 'Softwares', 'Despesa'),
  ('a1940000-0000-0000-0000-0000000000c3', 'a1940000-0000-0000-0000-0000000000a1', 'Honorários', 'Receita');
INSERT INTO public.centros_custo (id, empresa_id, nome, ativo) VALUES
  ('a1940000-0000-0000-0000-0000000000e1', 'a1940000-0000-0000-0000-0000000000a1', 'Obras', true),
  ('a1940000-0000-0000-0000-0000000000e2', 'a1940000-0000-0000-0000-0000000000a1', 'Obras SP', true),
  ('a1940000-0000-0000-0000-0000000000e3', 'a1940000-0000-0000-0000-0000000000a1', 'Parado', false);
INSERT INTO public.despesas (id, empresa_id, descricao, valor, status, data_vencimento, categoria_id, centro_custo_id, deleted_at) VALUES
  ('a1940000-0000-0000-0000-0000000000d1', 'a1940000-0000-0000-0000-0000000000a1', 'CAD', 100, 'Pendente', '2026-12-01', 'a1940000-0000-0000-0000-0000000000c2', 'a1940000-0000-0000-0000-0000000000e2', NULL),
  ('a1940000-0000-0000-0000-0000000000d2', 'a1940000-0000-0000-0000-0000000000a1', 'BIM', 200, 'Pendente', '2026-12-02', 'a1940000-0000-0000-0000-0000000000c2', NULL, NULL),
  ('a1940000-0000-0000-0000-0000000000d3', 'a1940000-0000-0000-0000-0000000000a1', 'Apagada', 300, 'Pendente', '2026-12-03', 'a1940000-0000-0000-0000-0000000000c2', NULL, now());
INSERT INTO public.lancamento_rateios (empresa_id, lancamento_id, tipo_lancamento, centro_custo_id, percentual) VALUES
  ('a1940000-0000-0000-0000-0000000000a1', 'a1940000-0000-0000-0000-0000000000d2', 'despesa', 'a1940000-0000-0000-0000-0000000000e1', 60),
  ('a1940000-0000-0000-0000-0000000000a1', 'a1940000-0000-0000-0000-0000000000d2', 'despesa', 'a1940000-0000-0000-0000-0000000000e2', 40);
SET LOCAL session_replication_role = 'origin';

SELECT ok(NOT has_function_privilege('anon', 'public.juntar_cadastro_financeiro(text, uuid, uuid)', 'EXECUTE'), 'anon não junta');
SELECT ok(NOT has_function_privilege('anon', 'public.cadastros_financeiros_uso()', 'EXECUTE'), 'anon não vê o uso');

SELECT set_config('role', 'authenticated', true);
SELECT pg_temp.como('a1940000-0000-0000-0000-000000000002');
SELECT is((SELECT count(*)::int FROM public.cadastros_financeiros_uso()), 0, 'quem não vê o financeiro não vê uso');
SELECT throws_like($$ SELECT public.juntar_cadastro_financeiro('categorias_financeiras', 'a1940000-0000-0000-0000-0000000000c2', 'a1940000-0000-0000-0000-0000000000c1') $$, '%precisam existir%', 'nem junta');
SELECT pg_temp.como('a1940000-0000-0000-0000-000000000003');
SELECT throws_like($$ SELECT public.juntar_cadastro_financeiro('categorias_financeiras', 'a1940000-0000-0000-0000-0000000000c2', 'a1940000-0000-0000-0000-0000000000c1') $$, '%precisam existir%', 'outra empresa não junta');

SELECT pg_temp.como('a1940000-0000-0000-0000-000000000001');
SELECT is((SELECT usos FROM public.cadastros_financeiros_uso() WHERE cadastro_id = 'a1940000-0000-0000-0000-0000000000c2'), 2, 'conta só o que não foi excluído');
SELECT is((SELECT usos FROM public.cadastros_financeiros_uso() WHERE cadastro_id = 'a1940000-0000-0000-0000-0000000000e2'), 2, 'centro conta o direto e o rateado');
SELECT throws_like($$ SELECT public.juntar_cadastro_financeiro('categorias_financeiras', 'a1940000-0000-0000-0000-0000000000c2', 'a1940000-0000-0000-0000-0000000000c3') $$, '%mesmo tipo%', 'despesa não vira receita');
SELECT throws_like($$ SELECT public.juntar_cadastro_financeiro('centros_custo', 'a1940000-0000-0000-0000-0000000000e2', 'a1940000-0000-0000-0000-0000000000e3') $$, '%ativo%', 'centro parado não recebe');
SELECT throws_like($$ SELECT public.juntar_cadastro_financeiro('despesas', 'a1940000-0000-0000-0000-0000000000e2', 'a1940000-0000-0000-0000-0000000000e1') $$, '%desconhecido%', 'tabela fora da lista é recusada');
SELECT is(public.juntar_cadastro_financeiro('categorias_financeiras', 'a1940000-0000-0000-0000-0000000000c2', 'a1940000-0000-0000-0000-0000000000c1'), 2, 'junta e diz quantos mudaram');
SELECT is((SELECT count(*)::int FROM public.despesas WHERE categoria_id = 'a1940000-0000-0000-0000-0000000000c1'), 2, 'os lançamentos foram para a que ficou');
SELECT is((SELECT count(*)::int FROM public.categorias_financeiras WHERE id = 'a1940000-0000-0000-0000-0000000000c2'), 0, 'a duplicada saiu da lista');
SELECT is(public.juntar_cadastro_financeiro('centros_custo', 'a1940000-0000-0000-0000-0000000000e2', 'a1940000-0000-0000-0000-0000000000e1'), 2, 'centro: conta direto e rateado');
SELECT is((SELECT string_agg(percentual::text, '|') FROM public.lancamento_rateios WHERE lancamento_id = 'a1940000-0000-0000-0000-0000000000d2'), '100.00', 'rateio entre os dois vira uma linha de 100%');
SELECT isnt((SELECT deleted_at FROM public.centros_custo WHERE id = 'a1940000-0000-0000-0000-0000000000e2'), NULL, 'centro de origem excluído');
SELECT * FROM finish();
ROLLBACK;
