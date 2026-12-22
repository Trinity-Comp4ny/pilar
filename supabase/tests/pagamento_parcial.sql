-- pgTAP: pagamento parcial e conciliação de vários lançamentos (SPEC 204).
-- Cobre: parcial deixa o resto em aberto; juros, multa e desconto; desfazer em qualquer ordem;
-- editar o saldo; parcela não conta em dobro; recorrência usa o valor cheio; um Pix para várias
-- parcelas; soma que não bate; desfazer a conciliação; isolamento entre empresas.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(50);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
CREATE FUNCTION pg_temp.r(p_n text) RETURNS uuid LANGUAGE sql AS $$ SELECT ('a2000000-0000-0000-0000-00000000' || p_n)::uuid $$;
CREATE FUNCTION pg_temp.titulo(p_n text) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws(' ', status, valor, COALESCE(valor_original::text, '-')) FROM public.receitas WHERE id = pg_temp.r(p_n);
$$;
CREATE FUNCTION pg_temp.pagar(p_n text, p_valor numeric, p_juros numeric DEFAULT 0, p_desconto numeric DEFAULT 0) RETURNS uuid LANGUAGE sql AS $$
  SELECT public.rpc_registrar_pagamento('receita', pg_temp.r(p_n), current_date, p_valor, pg_temp.r('c001'), p_juros, 0, p_desconto);
$$;
CREATE FUNCTION pg_temp.mov(p_desc text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM public.extrato_movimentos WHERE descricao = p_desc $$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  (pg_temp.r('00a1'), 'Empresa A 200', NULL, true, '{"financeiro": true}'),
  (pg_temp.r('00b1'), 'Empresa B 200', NULL, true, '{"financeiro": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  (pg_temp.r('0001'), 'admin@a200.test', '{}', 'authenticated', 'authenticated', now()),
  (pg_temp.r('0002'), 'colab@a200.test', '{}', 'authenticated', 'authenticated', now()),
  (pg_temp.r('0003'), 'admin@b200.test', '{}', 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  (pg_temp.r('0001'), pg_temp.r('00a1'), 'Dev', 'Local', 'admin@a200.test', 'admin', true),
  (pg_temp.r('0002'), pg_temp.r('00a1'), 'Rafael', 'Mendes', 'colab@a200.test', 'colaborador', true),
  (pg_temp.r('0003'), pg_temp.r('00b1'), 'Outra', 'Empresa', 'admin@b200.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

SELECT pg_temp.como(pg_temp.r('0001')::text);
INSERT INTO public.contas (id, empresa_id, nome, banco) VALUES
  (pg_temp.r('c001'), pg_temp.r('00a1'), 'Bradesco', 'Bradesco'), (pg_temp.r('c009'), pg_temp.r('00b1'), 'Alheia', 'Itaú');
INSERT INTO public.receitas (id, empresa_id, descricao, valor, data_vencimento, status, recorrente, periodicidade, nota_fiscal) VALUES
  (pg_temp.r('a001'), pg_temp.r('00a1'), 'Consultoria', 1000, current_date + 5, 'Pendente', true, 'mensal', 'NF 10');
INSERT INTO public.receitas (id, empresa_id, descricao, valor, data_vencimento, status, grupo_parcela, parcela_numero, parcela_total) VALUES
  (pg_temp.r('a011'), pg_temp.r('00a1'), 'Projeto (1/3)', 500, current_date - 30, 'Atrasado', pg_temp.r('9999'), 1, 3),
  (pg_temp.r('a012'), pg_temp.r('00a1'), 'Projeto (2/3)', 500, current_date, 'Pendente', pg_temp.r('9999'), 2, 3),
  (pg_temp.r('a013'), pg_temp.r('00a1'), 'Projeto (3/3)', 500, current_date + 30, 'Pendente', pg_temp.r('9999'), 3, 3);
INSERT INTO public.despesas (id, empresa_id, descricao, valor, data_vencimento, status) VALUES
  (pg_temp.r('d001'), pg_temp.r('00a1'), 'Aluguel', 2000, current_date - 5, 'Pendente');
INSERT INTO public.despesas (id, empresa_id, descricao, valor, data_vencimento, data_pagamento, status) VALUES
  (pg_temp.r('d002'), pg_temp.r('00a1'), 'Energia', 300, current_date, current_date, 'Pago');
INSERT INTO public.receitas (id, empresa_id, descricao, valor, data_vencimento, status) VALUES
  (pg_temp.r('b001'), pg_temp.r('00b1'), 'De outra empresa', 100, current_date, 'Pendente');

SELECT set_config('role', 'authenticated', true);

-- Parcial, segundo parcial e quitação
CREATE TEMP TABLE p AS SELECT pg_temp.pagar('a001', 600) AS id;
SELECT is(pg_temp.titulo('a001'), 'Pendente 400.00 1000.00', 'paga 600 de 1.000: ficam 400 em aberto');
SELECT is((SELECT concat_ws(' ', status, valor, nota_fiscal IS NULL, recorrente) FROM public.receitas WHERE id = (SELECT id FROM p)),
  'Recebido 600.00 t f', 'o recebido entra como lançamento próprio, sem nota e sem recorrência');
SELECT is((SELECT sum(valor) FROM public.receitas WHERE status = 'Recebido'), 600.00, 'o recebido soma 600');
SELECT throws_ok($$SELECT public.rpc_registrar_pagamento('receita', pg_temp.r('a001'), current_date, 100, pg_temp.r('c001'), p_saldo => 1000)$$,
  '55000', NULL, 'tela desatualizada não paga duas vezes');
SELECT throws_ok($$SELECT pg_temp.pagar('a001', 400.01)$$, '22023', NULL, 'não paga mais do que falta');
SELECT throws_ok($$SELECT pg_temp.pagar('a001', -5)$$, '22023', NULL, 'valor negativo não entra');
SELECT lives_ok($$SELECT pg_temp.pagar('a001', 100, 10)$$, 'segundo parcial, com juros');
SELECT is(pg_temp.titulo('a001'), 'Pendente 300.00 1000.00', 'juros não abatem a dívida');
UPDATE public.receitas SET valor = 350 WHERE id = pg_temp.r('a001');
SELECT is(pg_temp.titulo('a001'), 'Pendente 350.00 1050.00', 'editar o que falta corrige o valor cheio junto');
UPDATE public.receitas SET valor = 300 WHERE id = pg_temp.r('a001');
SELECT is(pg_temp.pagar('a001', 300, 0, 20), pg_temp.r('a001'), 'quitar o resto baixa o próprio título');
SELECT is(pg_temp.titulo('a001'), 'Recebido 280.00 1000.00', 'com desconto de 20 entram 280');

-- Voltar atrás
SELECT throws_ok($$SELECT public.rpc_soft_delete('receitas', (SELECT id FROM p))$$, '55000', NULL, 'não tira um parcial com o título quitado');
UPDATE public.receitas SET status = 'Pendente' WHERE id = pg_temp.r('a001');
SELECT is(pg_temp.titulo('a001'), 'Pendente 300.00 1000.00', 'reabrir devolve o saldo sem o desconto');
SELECT is((SELECT desconto FROM public.receitas WHERE id = pg_temp.r('a001')), 0.00, 'e zera o desconto');
SELECT lives_ok($$SELECT public.rpc_soft_delete('receitas', (SELECT id FROM p))$$, 'exclui o primeiro parcial');
SELECT is(pg_temp.titulo('a001'), 'Pendente 900.00 1000.00', 'os 600 voltam para o que falta');
SELECT lives_ok($$SELECT public.rpc_restaurar('receitas', (SELECT id FROM p))$$, 'desfaz a exclusão');
SELECT is(pg_temp.titulo('a001'), 'Pendente 300.00 1000.00', 'e os 600 são abatidos de novo');
SELECT throws_ok($$UPDATE public.receitas SET valor = 1 WHERE id = (SELECT id FROM p)$$, '55000', NULL, 'o valor do parcial não muda');
SELECT throws_ok($$UPDATE public.receitas SET status = 'Pendente' WHERE id = (SELECT id FROM p)$$, '55000', NULL, 'nem a situação');
SELECT is_empty($$SELECT * FROM public.rpc_buscar_duplicatas('receita', 600, current_date + 5, 'Consultoria', NULL, NULL, pg_temp.r('a001'))$$,
  'o parcial não aparece como duplicata do próprio título');

-- Quem repete usa o valor cheio
RESET role;
UPDATE public.receitas SET data_vencimento = current_date WHERE id = pg_temp.r('a001');
SELECT public._gerar_recorrencias(pg_temp.r('00a1'));
SELECT is((SELECT DISTINCT valor FROM public.receitas WHERE receita_pai_id = pg_temp.r('a001')), 1000.00, 'o próximo mês nasce com 1.000');
SELECT is((SELECT count(*) FROM public.notificacoes WHERE referencia_id = (SELECT id FROM p) AND destinatario_id = pg_temp.r('0001'))::int, 0, 'quem registrou não é avisado do próprio registro');
SELECT set_config('role', 'authenticated', true);

-- Parcelas
SELECT lives_ok($$SELECT pg_temp.pagar('a011', 200)$$, 'parcial numa parcela');
SELECT is((SELECT concat_ws(' ', pagas, total_parcelas, total_pago, saldo, status) FROM public.get_grupos_parcela_resumo(ARRAY[pg_temp.r('9999')])),
  '0 3 200.00 1300.00 parcial', 'soma no pago e continuam 3 parcelas');

-- Conciliação: um Pix para várias parcelas
SELECT lives_ok($$SELECT public.extrato_importar(pg_temp.r('c001'), 'x.ofx', repeat('b', 64), jsonb_build_array(
  jsonb_build_object('data', current_date, 'descricao', 'PIX CLIENTE', 'valor', 1000),
  jsonb_build_object('data', current_date, 'descricao', 'PIX SOBRA', 'valor', 320),
  jsonb_build_object('data', current_date, 'descricao', 'ALUGUEL E LUZ', 'valor', -2350)))$$, 'importa o extrato');
SELECT is((SELECT count(*) FROM public.extrato_buscar_lancamentos(pg_temp.mov('PIX CLIENTE'), 'projeto'))::int, 4, 'a busca traz as três parcelas e o parcial recebido hoje');
SELECT is((SELECT count(*) FROM public.extrato_buscar_lancamentos(pg_temp.mov('PIX CLIENTE'), '300'))::int, 2, 'e acha por valor');
SELECT is((SELECT count(*) FROM public.extrato_buscar_lancamentos(pg_temp.mov('ALUGUEL E LUZ')))::int, 2, 'saída traz despesa em aberto e a já paga perto da data');
SELECT throws_ok($$SELECT public.extrato_conciliar_varios(pg_temp.mov('PIX CLIENTE'), jsonb_build_array(
  jsonb_build_object('alvo', pg_temp.r('a011'), 'principal', 300), jsonb_build_object('alvo', pg_temp.r('a012'), 'principal', 500)))$$,
  '22023', NULL, 'soma que não bate com o banco não passa');
SELECT is(pg_temp.titulo('a012'), 'Pendente 500.00 -', 'e nada fica pela metade');
SELECT lives_ok($$SELECT public.extrato_conciliar_varios(pg_temp.mov('PIX CLIENTE'), jsonb_build_array(
  jsonb_build_object('alvo', pg_temp.r('a011'), 'principal', 300), jsonb_build_object('alvo', pg_temp.r('a012'), 'principal', 500),
  jsonb_build_object('alvo', pg_temp.r('a013'), 'principal', 200)))$$, 'um Pix quita duas parcelas e paga parte da terceira');
SELECT is(pg_temp.titulo('a011') || '|' || pg_temp.titulo('a012') || '|' || pg_temp.titulo('a013'),
  'Recebido 300.00 500.00|Recebido 500.00 -|Pendente 300.00 500.00', 'cada parcela no estado certo');
SELECT matches((SELECT alvo ->> 'descricao' FROM public.extrato_fila(pg_temp.r('c001')) WHERE descricao = 'PIX CLIENTE'), '^3 lançamentos: ', 'a fila mostra os três');
SELECT throws_ok($$SELECT public.extrato_conciliar_varios(pg_temp.mov('PIX SOBRA'), jsonb_build_array(jsonb_build_object('alvo', pg_temp.r('a012'), 'principal', 500)))$$,
  '55000', NULL, 'lançamento já conciliado não entra em outra movimentação');
SELECT lives_ok($$SELECT public.extrato_conciliar_varios(pg_temp.mov('PIX SOBRA'), jsonb_build_array(jsonb_build_object('alvo', pg_temp.r('a013'), 'principal', 300, 'juros', 20)))$$,
  'Pix maior que a dívida entra com juros');
SELECT throws_ok($$SELECT public.extrato_desfazer(pg_temp.mov('PIX CLIENTE'))$$, '55000', NULL, 'desfazer fora de ordem avisa e não muda nada');
SELECT lives_ok($$SELECT public.extrato_desfazer(pg_temp.mov('PIX SOBRA'))$$, 'desfaz o último');
SELECT lives_ok($$SELECT public.extrato_desfazer(pg_temp.mov('PIX CLIENTE'))$$, 'e depois o primeiro');
SELECT is(pg_temp.titulo('a011') || '|' || pg_temp.titulo('a012') || '|' || pg_temp.titulo('a013'),
  'Atrasado 300.00 500.00|Pendente 500.00 -|Pendente 500.00 -', 'tudo volta ao que era, menos o parcial feito à mão');

-- Despesa em aberto com juros mais uma já paga
SELECT lives_ok($$SELECT public.extrato_conciliar_varios(pg_temp.mov('ALUGUEL E LUZ'), jsonb_build_array(
  jsonb_build_object('alvo', pg_temp.r('d001'), 'principal', 2000, 'juros', 50), jsonb_build_object('alvo', pg_temp.r('d002'), 'principal', 300)))$$,
  'saída cobre uma conta com juros e outra que já estava paga');

-- Isolamento
SELECT throws_ok($$SELECT pg_temp.pagar('b001', 50)$$, 'P0002', NULL, 'título de outra empresa não existe para mim');
SELECT throws_ok($$SELECT public.rpc_registrar_pagamento('despesa', pg_temp.r('d002'), current_date, 1, pg_temp.r('c009'))$$, 'P0002', NULL, 'nem a conta dela');
SELECT pg_temp.como(pg_temp.r('0002')::text);
SELECT throws_ok($$SELECT pg_temp.pagar('a012', 50)$$, '42501', NULL, 'colaborador sem financeiro não registra');
-- Comprovante que o cliente mandou pelo portal
SELECT set_config('role', 'postgres', true);
SELECT pg_temp.como(pg_temp.r('0001')::text);
INSERT INTO public.clientes (id, empresa_id, nome) VALUES (pg_temp.r('e001'), pg_temp.r('00a1'), 'Cliente do portal');
INSERT INTO public.receitas (id, empresa_id, cliente_id, descricao, valor, data_vencimento, status) VALUES
  (pg_temp.r('a021'), pg_temp.r('00a1'), pg_temp.r('e001'), 'Entrada', 1000, current_date, 'Pendente');
CREATE FUNCTION pg_temp.informes() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(status, ', ' ORDER BY created_at) FROM public.pagamentos_informados WHERE receita_id = pg_temp.r('a021') $$;
CREATE FUNCTION pg_temp.informar(p_min int) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.pagamentos_informados (empresa_id, receita_id, cliente_id, informado_por_nome, data_pagamento, comprovante_path, comprovante_nome, created_at)
  VALUES (pg_temp.r('00a1'), pg_temp.r('a021'), pg_temp.r('e001'), 'Maria', current_date, 'x', 'x.pdf', now() + p_min * interval '1 minute') $$;
SELECT pg_temp.informar(1);
CREATE TEMP TABLE pi AS SELECT pg_temp.pagar('a021', 600) AS id;
SELECT is(pg_temp.informes(), 'confirmado', 'receber uma parte encerra a conferência do comprovante');
SELECT public.rpc_soft_delete('receitas', (SELECT id FROM pi));
SELECT is(pg_temp.informes(), 'em_analise', 'excluir o parcial devolve o comprovante para conferir');
SELECT pg_temp.pagar('a021', 600);
SELECT lives_ok($$SELECT pg_temp.informar(2)$$, 'o cliente pode mandar o comprovante do restante');
SELECT pg_temp.pagar('a021', 400);
SELECT is(pg_temp.informes(), 'confirmado, confirmado', 'quitar encerra o segundo');
UPDATE public.receitas SET status = 'Pendente' WHERE id = pg_temp.r('a021');
SELECT is(pg_temp.informes(), 'confirmado, em_analise', 'desfazer a quitação reabre só o da quitação');
UPDATE public.pagamentos_informados SET status = 'recusado', motivo_recusa = 'x' WHERE receita_id = pg_temp.r('a021') AND status = 'em_analise';
DELETE FROM public.pagamentos_informados WHERE receita_id = pg_temp.r('a021') AND status = 'recusado';
SELECT pg_temp.pagar('a021', 400);
UPDATE public.receitas SET status = 'Pendente' WHERE id = pg_temp.r('a021');
SELECT is(pg_temp.informes(), 'confirmado', 'e não o de um parcial que continua valendo');

SELECT * FROM finish();
ROLLBACK;
