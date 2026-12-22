-- SPEC 199: recorrência que se repete e desconto que preserva o valor original.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(15);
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
INSERT INTO centros_custo(id, empresa_id, nome, ativo) VALUES ('19800000-0000-0000-0000-0000000000cc', '19800000-0000-0000-0000-000000000001', 'Escritório', true);
INSERT INTO despesas(id, empresa_id, descricao, valor, data_vencimento, data_competencia, status, recorrente, periodicidade, centro_custo_id, forma_pagamento)
VALUES ('19800000-0000-0000-0000-0000000000d1', '19800000-0000-0000-0000-000000000001', 'Aluguel', 2000, CURRENT_DATE, CURRENT_DATE, 'Pendente', true, 'mensal', '19800000-0000-0000-0000-0000000000cc', 'Boleto'),
  ('19800000-0000-0000-0000-0000000000d2', '19800000-0000-0000-0000-000000000002', 'De outra empresa', 1, CURRENT_DATE, CURRENT_DATE, 'Pendente', true, 'mensal', NULL, NULL);
INSERT INTO receitas(id, empresa_id, descricao, valor, data_vencimento, status, recorrente, periodicidade)
VALUES ('19800000-0000-0000-0000-0000000000f1', '19800000-0000-0000-0000-000000000001', 'Consultoria', 900, CURRENT_DATE, 'Recebido', true, 'mensal');
INSERT INTO lancamento_rateios(empresa_id, lancamento_id, tipo_lancamento, centro_custo_id, percentual)
VALUES ('19800000-0000-0000-0000-000000000001', '19800000-0000-0000-0000-0000000000d1', 'despesa', '19800000-0000-0000-0000-0000000000cc', 100);
SELECT set_config('request.jwt.claims', '{"sub":"19800000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}', true);
SET LOCAL role authenticated;
SELECT ok(rpc_gerar_despesas_recorrentes() >= 4, 'gera as próximas da despesa e da receita');
SELECT ok((SELECT count(*) FROM despesas WHERE descricao = 'Aluguel') >= 3, 'despesa: próximos meses criados');
SELECT ok((SELECT max(data_vencimento) FROM despesas WHERE descricao = 'Aluguel') > CURRENT_DATE + 30, 'chega até o mês que vem');
SELECT is((SELECT count(*)::int FROM despesas WHERE descricao = 'Aluguel' AND recorrente), 1, 'só o último da série é recorrente');
SELECT ok((SELECT bool_and(centro_custo_id IS NOT NULL AND forma_pagamento = 'Boleto' AND data_competencia IS NOT NULL) FROM despesas WHERE descricao = 'Aluguel'), 'leva centro de custo, forma e competência');
SELECT is((SELECT count(*) FROM lancamento_rateios), (SELECT count(*) FROM despesas WHERE descricao = 'Aluguel'), 'leva o rateio');
SELECT is((SELECT count(*)::int FROM receitas WHERE descricao = 'Consultoria' AND status = 'Pendente'), (SELECT count(*)::int - 1 FROM receitas WHERE descricao = 'Consultoria'), 'as próximas nascem em aberto');
SELECT is(rpc_gerar_despesas_recorrentes(), 0, 'rodar de novo não duplica');
RESET role;
SELECT is((SELECT count(*)::int FROM despesas WHERE descricao = 'De outra empresa'), 1, 'a tela só gera para a própria empresa');
INSERT INTO despesas(empresa_id, descricao, valor, data_vencimento, status, recorrente, periodicidade)
VALUES ('19800000-0000-0000-0000-000000000001', 'Dia 31', 1, '2026-01-31', 'Pago', true, 'mensal');
SELECT public._gerar_recorrencias('19800000-0000-0000-0000-000000000001');
SELECT is((SELECT string_agg(to_char(data_vencimento, 'DD/MM'), ' ' ORDER BY data_vencimento) FROM (SELECT data_vencimento FROM despesas WHERE descricao = 'Dia 31' ORDER BY 1 LIMIT 4) x), '31/01 28/02 31/03 30/04', 'dia 31 encurta em fevereiro e volta em março');

INSERT INTO despesas(empresa_id, descricao, valor, data_vencimento, status, grupo_parcela, parcela_numero, parcela_total)
SELECT '19800000-0000-0000-0000-000000000001', 'Máquina', 500, CURRENT_DATE + 30 * n, 'Pendente', '19800000-0000-0000-0000-0000000000e1', n, 2 FROM generate_series(1, 2) n;
SELECT set_config('request.jwt.claims', '{"sub":"19800000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}', true);
SET LOCAL role authenticated;
SELECT is(rpc_grupo_parcela_quitar_antecipado('19800000-0000-0000-0000-0000000000e1', CURRENT_DATE, NULL, 100), 2, 'quita com desconto');
SELECT is((SELECT sum(valor) FROM despesas WHERE descricao = 'Máquina'), 900::numeric, 'valor é o que saiu da conta');
SELECT is((SELECT sum(valor_original) FROM lancamentos WHERE descricao = 'Máquina'), 1000::numeric, 'o original fica guardado');
UPDATE despesas SET status = 'Pendente' WHERE descricao = 'Máquina' AND parcela_numero = 1;
SELECT is((SELECT valor FROM despesas WHERE descricao = 'Máquina' AND parcela_numero = 1), 500::numeric, 'desfazer a baixa devolve o valor original');
RESET role;
SELECT set_config('request.jwt.claims', '{"sub":"19800000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal2"}', true);
SET LOCAL role authenticated;
SELECT throws_ok('SELECT rpc_gerar_despesas_recorrentes()', '42501', NULL, 'sem o Financeiro não gera');
RESET role;
SELECT * FROM finish();
ROLLBACK;
