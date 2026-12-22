-- SPEC 199: cada compra no cartão na fatura certa, pelo dia de fechamento e de vencimento.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(17);
INSERT INTO empresas(id, nome, onboarding_completed, features, nivel_override, nivel_override_motivo) VALUES
  ('19800000-0000-0000-0000-000000000001', 'Escritório A', true, '{"financeiro":true}', 'ouro', 'fixture_pre_existente'),
  ('19800000-0000-0000-0000-000000000002', 'Escritório B', true, '{"financeiro":true}', 'ouro', 'fixture_pre_existente');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users(id, email, aud, role) VALUES
  ('19800000-0000-0000-0000-0000000000a1', 'admin198@teste.com', 'authenticated', 'authenticated'),
  ('19800000-0000-0000-0000-0000000000a2', 'outra198@teste.com', 'authenticated', 'authenticated'),
  ('19800000-0000-0000-0000-0000000000a3', 'func198@teste.com', 'authenticated', 'authenticated');
SET LOCAL session_replication_role = 'origin';
INSERT INTO profiles(id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('19800000-0000-0000-0000-0000000000a1', '19800000-0000-0000-0000-000000000001', 'A', 'A', 'admin198@teste.com', 'admin', true),
  ('19800000-0000-0000-0000-0000000000a2', '19800000-0000-0000-0000-000000000002', 'B', 'B', 'outra198@teste.com', 'admin', true),
  ('19800000-0000-0000-0000-0000000000a3', '19800000-0000-0000-0000-000000000001', 'C', 'C', 'func198@teste.com', 'user', true);
INSERT INTO cartoes(id, empresa_id, nome, dia_fechamento, dia_vencimento, limite, tipo) VALUES
  ('19800000-0000-0000-0000-0000000000c1', '19800000-0000-0000-0000-000000000001', 'Fecha 10', 10, 20, 5000, 'credito'),
  ('19800000-0000-0000-0000-0000000000c2', '19800000-0000-0000-0000-000000000001', 'Fecha 25', 25, 5, 5000, 'credito'),
  ('19800000-0000-0000-0000-0000000000c3', '19800000-0000-0000-0000-000000000001', 'Fecha 31', 31, 10, 5000, 'credito');
INSERT INTO contas(id, empresa_id, nome, banco, saldo_inicial) VALUES
  ('19800000-0000-0000-0000-0000000000b1', '19800000-0000-0000-0000-000000000001', 'Conta', 'Banco', 1000);
CREATE FUNCTION pg_temp.fatura(p text) RETURNS text LANGUAGE sql AS $$
  SELECT to_char(f.data_vencimento, 'YYYY-MM-DD') FROM public.despesas d JOIN public.faturas f ON f.id = d.fatura_id WHERE d.descricao = p $$;
CREATE FUNCTION pg_temp.compra(p_desc text, p_cartao text, p_data date, p_status text DEFAULT 'Pendente') RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.despesas(empresa_id, descricao, valor, data_vencimento, status, cartao_id)
  VALUES ('19800000-0000-0000-0000-000000000001', p_desc, 100, p_data, p_status::public.status_financeiro, ('19800000-0000-0000-0000-0000000000' || p_cartao)::uuid) $$;
SELECT set_config('request.jwt.claims', '{"sub":"19800000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}', true);
SET LOCAL role authenticated;
-- 3 parcelas, compra em 30/01: todas guardam a data da compra na competência, como o formulário grava.
INSERT INTO despesas(empresa_id, descricao, valor, data_vencimento, data_competencia, status, cartao_id, grupo_parcela, parcela_numero, parcela_total)
SELECT '19800000-0000-0000-0000-000000000001', 'P' || n, 100, ('2027-01-30'::date + make_interval(months => n - 1))::date, '2027-01-30', 'Pendente',
  '19800000-0000-0000-0000-0000000000c1', '19800000-0000-0000-0000-0000000000e1', n, 3 FROM generate_series(1, 3) n;
SELECT is(pg_temp.fatura('P1'), '2027-02-20', 'parcela 1 na fatura da compra');
SELECT is(pg_temp.fatura('P2'), '2027-03-20', 'parcela 2 na fatura seguinte');
SELECT is(pg_temp.fatura('P3'), '2027-04-20', 'parcela 3 duas faturas depois');

SELECT pg_temp.compra('vespera', 'c2', '2027-01-24', 'Atrasado');
SELECT pg_temp.compra('no fechamento', 'c2', '2027-01-25');
SELECT is(pg_temp.fatura('vespera'), '2027-02-05', 'véspera do fechamento: fatura que fecha');
SELECT is(pg_temp.fatura('no fechamento'), '2027-03-05', 'dia do fechamento: próxima fatura');
SELECT is((SELECT status::text FROM despesas WHERE descricao = 'vespera'), 'Pendente', 'compra no cartão não nasce atrasada');

SELECT pg_temp.compra('29/04', 'c3', '2028-04-29');
SELECT pg_temp.compra('30/04', 'c3', '2028-04-30');
SELECT is(pg_temp.fatura('29/04'), '2028-05-10', 'cartão que fecha 31 fecha 30/04: antes disso, a de abril');
SELECT is(pg_temp.fatura('30/04'), '2028-06-10', 'e no dia 30/04, a de maio');

UPDATE despesas SET data_competencia = '2027-02-12', data_vencimento = '2027-02-12' WHERE descricao = 'vespera';
SELECT is(pg_temp.fatura('vespera'), '2027-03-05', 'mudar a data muda a fatura');
UPDATE despesas SET cartao_id = '19800000-0000-0000-0000-0000000000c1' WHERE descricao = 'vespera';
SELECT is(pg_temp.fatura('vespera'), '2027-03-20', 'mudar o cartão muda a fatura');
SELECT is((SELECT sum(valor_total) FROM faturas), (SELECT sum(valor) FROM despesas WHERE fatura_id IS NOT NULL), 'os totais acompanham a mudança');
UPDATE despesas SET cartao_id = NULL WHERE descricao = 'vespera';
SELECT ok(pg_temp.fatura('vespera') IS NULL, 'sair do cartão tira da fatura');

SELECT pagar_fatura((SELECT fatura_id FROM despesas WHERE descricao = 'no fechamento'), '19800000-0000-0000-0000-0000000000b1');
SELECT is((SELECT status::text FROM despesas WHERE descricao = 'no fechamento'), 'Pago', 'pagar a fatura baixa a compra');
SELECT pg_temp.compra('tardia', 'c2', '2027-02-01');
SELECT is((SELECT status || ' ' || (valor_total - valor_pago)::int FROM faturas WHERE id = (SELECT fatura_id FROM despesas WHERE descricao = 'tardia')),
  'Parcial 100', 'compra lançada depois reabre o saldo da fatura paga');

SELECT is((SELECT usado FROM view_cartao_resumo WHERE nome = 'Fecha 10'), 300::numeric, 'limite usado: o que falta pagar das faturas');
UPDATE despesas SET status = 'Pago' WHERE descricao = 'P1';
SELECT is((SELECT usado FROM view_cartao_resumo WHERE nome = 'Fecha 10'), 300::numeric, 'marcar a compra como paga não libera limite');
SELECT is((get_titulos_posicao('despesa') -> 'vencidos' ->> 'qtd')::int, 0, 'compra no cartão não conta como vencida');
RESET role;
SELECT * FROM finish();
ROLLBACK;
