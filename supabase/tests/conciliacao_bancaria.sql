-- pgTAP: conciliação bancária (SPEC 178).
-- Cobre: reimportar não duplica (mesmo arquivo e período sobreposto); dois iguais no mesmo dia entram
-- os dois; valores iguais trazem os dois candidatos; conciliar dá baixa sem criar lançamento; lote é
-- tudo ou nada; um lançamento casa com uma movimentação só; desfazer devolve o estado; isolamento.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(33);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
CREATE FUNCTION pg_temp.mov(p_desc text, p_n integer DEFAULT 1) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.extrato_movimentos WHERE descricao = p_desc ORDER BY id OFFSET p_n - 1 LIMIT 1;
$$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a1780000-0000-0000-0000-0000000000a1', 'Empresa A 178', NULL, true, '{"financeiro": true}'),
  ('a1780000-0000-0000-0000-0000000000b1', 'Empresa B 178', NULL, true, '{"financeiro": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1780000-0000-0000-0000-000000000001', 'admin@a178.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1780000-0000-0000-0000-000000000002', 'colab@a178.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1780000-0000-0000-0000-000000000003', 'admin@b178.test', '{}', 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1780000-0000-0000-0000-000000000001', 'a1780000-0000-0000-0000-0000000000a1', 'Dev', 'Local', 'admin@a178.test', 'admin', true),
  ('a1780000-0000-0000-0000-000000000002', 'a1780000-0000-0000-0000-0000000000a1', 'Rafael', 'Mendes', 'colab@a178.test', 'colaborador', true),
  ('a1780000-0000-0000-0000-000000000003', 'a1780000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b178.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

SELECT pg_temp.como('a1780000-0000-0000-0000-000000000001');
INSERT INTO public.contas (id, empresa_id, nome, banco) VALUES
  ('a1780000-0000-0000-0000-00000000c001', 'a1780000-0000-0000-0000-0000000000a1', 'Bradesco', 'Bradesco'),
  ('a1780000-0000-0000-0000-00000000c002', 'a1780000-0000-0000-0000-0000000000a1', 'Reserva', 'Itaú');
INSERT INTO public.receitas (id, empresa_id, descricao, valor, data_vencimento, status) VALUES
  ('a1780000-0000-0000-0000-00000000a003', 'a1780000-0000-0000-0000-0000000000a1', 'Parcela 3 de 6', 53333, current_date - 20, 'Atrasado'),
  ('a1780000-0000-0000-0000-00000000a004', 'a1780000-0000-0000-0000-0000000000a1', 'Parcela 4 de 6', 53333, current_date + 10, 'Pendente');
INSERT INTO public.despesas (id, empresa_id, descricao, valor, data_vencimento, status) VALUES
  ('a1780000-0000-0000-0000-00000000d001', 'a1780000-0000-0000-0000-0000000000a1', 'Aluguel', 5200, current_date - 5, 'Pendente');
INSERT INTO public.despesas (id, empresa_id, descricao, valor, data_vencimento, data_pagamento, status) VALUES
  ('a1780000-0000-0000-0000-00000000d002', 'a1780000-0000-0000-0000-0000000000a1', 'Ferro e Cia', 780, current_date - 3, current_date - 3, 'Pago');
INSERT INTO public.transferencias (id, empresa_id, conta_origem_id, conta_destino_id, valor, data_transferencia) VALUES
  ('a1780000-0000-0000-0000-00000000e001', 'a1780000-0000-0000-0000-0000000000a1', 'a1780000-0000-0000-0000-00000000c001', 'a1780000-0000-0000-0000-00000000c002', 2000, current_date - 4);

CREATE TEMP TABLE extrato AS SELECT jsonb_build_array(
  jsonb_build_object('data', current_date, 'descricao', 'PIX CONSTRUTORA HORIZONTE', 'valor', 53333),
  jsonb_build_object('data', current_date - 3, 'descricao', 'FERRO E CIA', 'valor', -780),
  jsonb_build_object('data', current_date - 4, 'descricao', 'ALUGUEL  ESCRITORIO', 'valor', -5200),
  jsonb_build_object('data', current_date - 4, 'descricao', 'TRANSF ENTRE CONTAS', 'valor', -2000),
  jsonb_build_object('data', current_date - 7, 'descricao', 'TARIFA', 'valor', -89),
  jsonb_build_object('data', current_date - 7, 'descricao', 'TARIFA', 'valor', -89)) AS linhas;
GRANT SELECT ON extrato TO authenticated;

SELECT set_config('role', 'authenticated', true);

-- Importar
SELECT results_eq(
  $$SELECT novas, repetidas FROM public.extrato_importar('a1780000-0000-0000-0000-00000000c001', 'novembro.ofx', repeat('a', 64), (SELECT linhas FROM extrato))$$,
  $$VALUES (6, 0)$$, 'as seis movimentações entram, inclusive duas tarifas iguais no mesmo dia');
SELECT results_eq(
  $$SELECT novas, repetidas, ja_importado_em IS NOT NULL FROM public.extrato_importar('a1780000-0000-0000-0000-00000000c001', 'novembro.ofx', repeat('a', 64), (SELECT linhas FROM extrato))$$,
  $$VALUES (0, 6, true)$$, 'o mesmo arquivo não entra de novo');
SELECT results_eq(
  $$SELECT novas, repetidas FROM public.extrato_importar('a1780000-0000-0000-0000-00000000c001', 'quinzena.ofx', repeat('b', 64),
    (SELECT linhas FROM extrato) || jsonb_build_array(jsonb_build_object('data', current_date, 'descricao', 'Nova', 'valor', 10)))$$,
  $$VALUES (1, 6)$$, 'período sobreposto só traz o que é novo');
SELECT is((SELECT count(*)::int FROM public.extrato_importacoes WHERE de = current_date - 7 AND ate = current_date), 2, 'guarda o período de cada arquivo');
SELECT throws_ok($$SELECT * FROM public.extrato_importar('a1780000-0000-0000-0000-00000000c001', 'x', repeat('c', 64), '[]')$$, '22023', NULL, 'extrato vazio é recusado');
SELECT throws_ok($$SELECT * FROM public.extrato_importar(gen_random_uuid(), 'x', repeat('c', 64), '[]')$$, 'P0002', NULL, 'conta inexistente é recusada');

-- Candidatos
SELECT is((SELECT jsonb_array_length(candidatos) FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001') WHERE valor = 53333), 2, 'duas parcelas de mesmo valor aparecem as duas');
SELECT is((SELECT candidatos -> 0 ->> 'descricao' FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001') WHERE valor = -5200), 'Aluguel', 'despesa em aberto de mesmo valor é candidata');
SELECT is((SELECT candidatos -> 0 ->> 'em_aberto' FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001') WHERE valor = -780), 'false', 'despesa já paga na data também é candidata');
SELECT is((SELECT candidatos -> 0 ->> 'tipo' FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001') WHERE valor = -2000), 'transferencia', 'transferência não vira despesa');
SELECT is((SELECT max(jsonb_array_length(candidatos)) FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001') WHERE valor = -89), 0, 'tarifa sem lançamento fica sem par');

-- Conciliar: tudo ou nada
SELECT throws_ok(format(
  $$SELECT public.extrato_conciliar(jsonb_build_array(
    jsonb_build_object('movimento', %L, 'tipo', 'despesa', 'alvo', 'a1780000-0000-0000-0000-00000000d001'),
    jsonb_build_object('movimento', %L, 'tipo', 'despesa', 'alvo', 'a1780000-0000-0000-0000-00000000d001')))$$,
  pg_temp.mov('ALUGUEL ESCRITORIO'), pg_temp.mov('TARIFA')), '55000', NULL, 'par que não corresponde derruba o lote');
SELECT is((SELECT status::text FROM public.despesas WHERE id = 'a1780000-0000-0000-0000-00000000d001'), 'Pendente', 'e nenhuma baixa fica pela metade');

CREATE TEMP TABLE antes AS SELECT (SELECT count(*) FROM public.receitas) AS r, (SELECT count(*) FROM public.despesas) AS d;
SELECT is(public.extrato_conciliar(jsonb_build_array(
    jsonb_build_object('movimento', pg_temp.mov('PIX CONSTRUTORA HORIZONTE'), 'tipo', 'receita', 'alvo', 'a1780000-0000-0000-0000-00000000a003'),
    jsonb_build_object('movimento', pg_temp.mov('ALUGUEL ESCRITORIO'), 'tipo', 'despesa', 'alvo', 'a1780000-0000-0000-0000-00000000d001'),
    jsonb_build_object('movimento', pg_temp.mov('FERRO E CIA'), 'tipo', 'despesa', 'alvo', 'a1780000-0000-0000-0000-00000000d002'),
    jsonb_build_object('movimento', pg_temp.mov('TRANSF ENTRE CONTAS'), 'tipo', 'transferencia', 'alvo', 'a1780000-0000-0000-0000-00000000e001'))),
  4, 'lote concilia as quatro');
SELECT results_eq($$SELECT status::text, data_recebimento, conta_id::text FROM public.receitas WHERE id = 'a1780000-0000-0000-0000-00000000a003'$$,
  $$VALUES ('Recebido', current_date, 'a1780000-0000-0000-0000-00000000c001')$$, 'a parcela recebe baixa na data e na conta do extrato');
SELECT results_eq($$SELECT status::text, data_pagamento, conta_id::text FROM public.despesas WHERE id = 'a1780000-0000-0000-0000-00000000d002'$$,
  $$VALUES ('Pago', current_date - 3, 'a1780000-0000-0000-0000-00000000c001')$$, 'a já paga só ganha a conta');
SELECT is((SELECT status::text FROM public.receitas WHERE id = 'a1780000-0000-0000-0000-00000000a004'), 'Pendente', 'a outra parcela igual fica em aberto');
SELECT results_eq($$SELECT (SELECT count(*) FROM public.receitas), (SELECT count(*) FROM public.despesas)$$, $$SELECT r, d FROM antes$$, 'conciliar não cria lançamento');
SELECT results_eq($$SELECT situacao, decidido_por, alvo ->> 'descricao' FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001') WHERE valor = 53333$$,
  $$VALUES ('conciliada', 'Dev Local', 'Parcela 3 de 6')$$, 'a fila diz quem conciliou e com o quê');
SELECT throws_ok(format($$SELECT public.extrato_conciliar(jsonb_build_array(jsonb_build_object('movimento', %L, 'tipo', 'receita', 'alvo', 'a1780000-0000-0000-0000-00000000a004')))$$,
  pg_temp.mov('PIX CONSTRUTORA HORIZONTE')), '55000', NULL, 'movimentação resolvida não concilia de novo');

-- Lançar, ignorar
SELECT isnt(public.extrato_lancar(pg_temp.mov('TARIFA'), 'Tarifa bancária'), NULL, 'cria a despesa da tarifa');
SELECT results_eq($$SELECT status::text, valor, data_pagamento FROM public.despesas WHERE descricao = 'Tarifa bancária'$$,
  $$VALUES ('Pago', 89::numeric, current_date - 7)$$, 'já efetivada na data do banco');
SELECT is((SELECT max(jsonb_array_length(candidatos)) FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001') WHERE valor = -89), 0, 'e ela não serve de par para a tarifa seguinte');
SELECT throws_ok(format($$SELECT public.extrato_ignorar(%L, ' ')$$, pg_temp.mov('Nova')), '22023', NULL, 'ignorar pede o motivo');
SELECT lives_ok(format($$SELECT public.extrato_ignorar(%L, 'Rendimento da conta')$$, pg_temp.mov('Nova')), 'ignora com motivo');

-- Desfazer
SELECT lives_ok(format($$SELECT public.extrato_desfazer(%L)$$, pg_temp.mov('PIX CONSTRUTORA HORIZONTE')), 'desfaz a conciliação');
SELECT results_eq($$SELECT status::text, data_recebimento, conta_id::text FROM public.receitas WHERE id = 'a1780000-0000-0000-0000-00000000a003'$$,
  $$VALUES ('Atrasado', NULL::date, NULL::text)$$, 'a parcela volta ao que era');
SELECT public.extrato_desfazer((SELECT id FROM public.extrato_movimentos WHERE criou_alvo));
SELECT is((SELECT count(*)::int FROM public.despesas WHERE descricao = 'Tarifa bancária'), 0, 'desfazer tira a despesa que o extrato criou');

-- Quem não vê dinheiro e outra empresa
SELECT pg_temp.como('a1780000-0000-0000-0000-000000000002');
SELECT is((SELECT count(*)::int FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001')), 0, 'colaborador sem financeiro não vê a fila');
SELECT throws_ok($$SELECT public.extrato_ignorar(gen_random_uuid(), 'x')$$, '42501', NULL, 'nem decide');
SELECT pg_temp.como('a1780000-0000-0000-0000-000000000003');
SELECT is((SELECT count(*)::int FROM public.extrato_fila('a1780000-0000-0000-0000-00000000c001')) + (SELECT count(*)::int FROM public.extrato_movimentos), 0, 'outra empresa não vê nada');
SELECT throws_ok($$SELECT * FROM public.extrato_importar('a1780000-0000-0000-0000-00000000c001', 'x', repeat('d', 64), '[]')$$, 'P0002', NULL, 'nem importa para a conta alheia');
SELECT set_config('role', 'postgres', true);
SELECT is((SELECT count(*)::int FROM public.extrato_movimentos WHERE empresa_id = 'a1780000-0000-0000-0000-0000000000a1' AND situacao = 'conciliada'), 3, 'e o que a empresa A conciliou continua lá');

SELECT * FROM finish();
ROLLBACK;
