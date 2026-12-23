-- pgTAP: maquininhas de cartão (SPEC 212).
-- Cobre: a taxa nasce, muda, é paga, volta, some e retorna junto com a receita; não muda sozinha;
-- recebimento parcial; recorrência; conciliação pelo valor líquido; lembretes; isolamento entre empresas.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(37);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
CREATE FUNCTION pg_temp.r(p_n text) RETURNS uuid LANGUAGE sql AS $$ SELECT ('a2110000-0000-0000-0000-00000000' || p_n)::uuid $$;
-- "situação valor vivo" da taxa de uma receita
CREATE FUNCTION pg_temp.taxa(p_receita uuid) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws(' ', status, valor, CASE WHEN deleted_at IS NULL THEN 'viva' ELSE 'excluída' END)
  FROM public.despesas WHERE taxa_de_receita_id = p_receita;
$$;
CREATE FUNCTION pg_temp.mov(p_desc text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM public.extrato_movimentos WHERE descricao = p_desc $$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  (pg_temp.r('00a1'), 'Empresa A 211', NULL, true, '{"financeiro": true}'),
  (pg_temp.r('00b1'), 'Empresa B 211', NULL, true, '{"financeiro": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  (pg_temp.r('0001'), 'admin@a211.test', '{}', 'authenticated', 'authenticated', now()),
  (pg_temp.r('0002'), 'colab@a211.test', '{}', 'authenticated', 'authenticated', now()),
  (pg_temp.r('0003'), 'admin@b211.test', '{}', 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  (pg_temp.r('0001'), pg_temp.r('00a1'), 'Dev', 'Local', 'admin@a211.test', 'admin', true),
  (pg_temp.r('0002'), pg_temp.r('00a1'), 'Rafael', 'Mendes', 'colab@a211.test', 'colaborador', true),
  (pg_temp.r('0003'), pg_temp.r('00b1'), 'Outra', 'Empresa', 'admin@b211.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.contas (id, empresa_id, nome, banco) VALUES
  (pg_temp.r('c001'), pg_temp.r('00a1'), 'Bradesco', 'Bradesco'), (pg_temp.r('c009'), pg_temp.r('00b1'), 'Alheia', 'Itaú');
INSERT INTO public.maquininhas (id, empresa_id, nome, conta_id) VALUES (pg_temp.r('e009'), pg_temp.r('00b1'), 'Alheia', pg_temp.r('c009'));

SELECT pg_temp.como(pg_temp.r('0001')::text);
SELECT set_config('role', 'authenticated', true);

-- Cadastro
SELECT lives_ok($$INSERT INTO public.maquininhas (id, empresa_id, nome, conta_id, taxa_debito, taxas_credito)
  VALUES (pg_temp.r('e001'), pg_temp.r('00a1'), 'Maquininha do escritório', pg_temp.r('c001'), 1.5, '{"1": 3.5, "2": 4.9}')$$, 'quem vê o financeiro cadastra');
SELECT throws_ok($$INSERT INTO public.maquininhas (empresa_id, nome, conta_id) VALUES (pg_temp.r('00a1'), 'X', pg_temp.r('c009'))$$,
  '42501', NULL, 'não aponta conta de outra empresa');
SELECT throws_ok($$INSERT INTO public.maquininhas (empresa_id, nome) VALUES (pg_temp.r('00b1'), 'X')$$, '42501', NULL, 'nem cadastra em outra empresa');
SELECT is((SELECT count(*)::int FROM public.maquininhas), 1, 'só vê as suas');

-- Criar
CREATE TEMP TABLE v AS SELECT (public.rpc_lancamentos_criar('receita', jsonb_build_array(jsonb_build_object(
  'descricao', 'Projeto de interiores', 'valor', 1000, 'data_vencimento', current_date + 3, 'data_competencia', current_date - 27,
  'conta_id', pg_temp.r('c001'), 'forma_pagamento', 'Cartão de Crédito',
  'maquininha_id', pg_temp.r('e001'), 'maquininha_parcelas', 1, 'maquininha_taxa_pct', 3.5))))[1] AS id;
SELECT is((SELECT concat_ws(' ', valor, taxa_maquininha) FROM public.receitas WHERE id = (SELECT id FROM v)), '1000.00 35.00', 'a receita fica cheia e sabe a taxa');
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 35.00 viva', 'a taxa entra como despesa em aberto');
SELECT results_eq($$SELECT d.descricao, d.data_vencimento, d.conta_id, c.nome FROM public.despesas d
  JOIN public.categorias_financeiras c ON c.id = d.categoria_id WHERE d.taxa_de_receita_id = (SELECT id FROM v)$$,
  $$VALUES ('Taxa do cartão: Projeto de interiores', current_date + 3, pg_temp.r('c001'), 'Taxas de cartão')$$, 'na mesma data e conta, com categoria própria');
SELECT results_eq($$SELECT maquininha_nome, taxa_maquininha FROM public.lancamentos WHERE id = (SELECT id FROM v)$$,
  $$VALUES ('Maquininha do escritório', 35.00)$$, 'a lista traz a maquininha e a taxa');

-- Editar, receber, desfazer
UPDATE public.receitas SET valor = 2000 WHERE id = (SELECT id FROM v);
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 70.00 viva', 'mudar o valor recalcula');
UPDATE public.receitas SET status = 'Recebido', data_recebimento = current_date WHERE id = (SELECT id FROM v);
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pago 70.00 viva', 'receber paga a taxa');
SELECT is((SELECT data_pagamento FROM public.despesas WHERE taxa_de_receita_id = (SELECT id FROM v)), current_date, 'no mesmo dia');
SELECT is((SELECT saldo_atual::numeric(14,2) FROM public.view_financas_resumo WHERE conta_id = pg_temp.r('c001')), 1930.00, 'o saldo da conta é o que o banco mostra');
UPDATE public.receitas SET status = 'Pendente', data_recebimento = NULL WHERE id = (SELECT id FROM v);
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 70.00 viva', 'voltar para pendente devolve a taxa');

-- Excluir, restaurar, trocar a forma
SELECT public.rpc_soft_delete('receitas', (SELECT id FROM v));
SELECT set_config('role', 'postgres', true);
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 70.00 excluída', 'excluir leva a taxa');
SELECT set_config('role', 'authenticated', true);
SELECT public.rpc_restaurar('receitas', (SELECT id FROM v));
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 70.00 viva', 'desfazer a exclusão traz de volta');
UPDATE public.receitas SET maquininha_id = NULL, maquininha_parcelas = NULL, maquininha_taxa_pct = NULL WHERE id = (SELECT id FROM v);
SELECT is(pg_temp.taxa((SELECT id FROM v)), NULL, 'virou Pix: a taxa sai');
UPDATE public.receitas SET maquininha_id = pg_temp.r('e001'), maquininha_parcelas = 2, maquininha_taxa_pct = 4.9 WHERE id = (SELECT id FROM v);
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 98.00 viva', 'voltou ao cartão: a mesma taxa reaparece com o valor novo');

-- A taxa não anda sozinha
SELECT throws_ok($$UPDATE public.despesas SET valor = 1 WHERE taxa_de_receita_id = (SELECT id FROM v)$$, '55000', NULL, 'o valor não muda na despesa');
SELECT throws_ok($$UPDATE public.despesas SET status = 'Pago', data_pagamento = current_date WHERE taxa_de_receita_id = (SELECT id FROM v)$$, '55000', NULL, 'nem a situação');
SELECT throws_ok($$SELECT public.rpc_soft_delete('despesas', (SELECT id FROM public.despesas WHERE taxa_de_receita_id = (SELECT id FROM v)))$$, '55000', NULL, 'nem se exclui');
SELECT lives_ok($$UPDATE public.despesas SET observacao = 'conferida' WHERE taxa_de_receita_id = (SELECT id FROM v)$$, 'observação é livre');
SELECT lives_ok($$UPDATE public.despesas SET status = 'Atrasado' WHERE taxa_de_receita_id = (SELECT id FROM v)$$, 'a rotina diária marca atrasado');
SELECT throws_ok($$UPDATE public.receitas SET maquininha_id = pg_temp.r('e009') WHERE id = (SELECT id FROM v)$$, 'P0002', NULL, 'não usa a maquininha de outra empresa');

-- Receber só uma parte: a taxa se divide
CREATE TEMP TABLE p AS SELECT public.rpc_registrar_pagamento('receita', (SELECT id FROM v), current_date, 500, pg_temp.r('c001')) AS id;
SELECT is(pg_temp.taxa((SELECT id FROM p)), 'Pago 24.50 viva', 'a parte recebida leva a sua taxa');
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 73.50 viva', 'e o resto fica com a dele');
SELECT public.rpc_soft_delete('receitas', (SELECT id FROM p));
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 98.00 viva', 'excluir o parcial devolve a taxa ao título');

-- Recorrência
UPDATE public.receitas SET recorrente = true, periodicidade = 'mensal' WHERE id = (SELECT id FROM v);
SELECT public.rpc_gerar_despesas_recorrentes();
SELECT ok((SELECT count(*) > 0 AND bool_and(pg_temp.taxa(id) = 'Pendente 98.00 viva') FROM public.receitas WHERE receita_pai_id = (SELECT id FROM v)), 'as próximas da série também têm taxa');

-- Conciliação: o banco mostra 1.902 (2.000 menos 98)
SELECT * FROM public.extrato_importar(pg_temp.r('c001'), 'extrato.ofx', repeat('a', 64), jsonb_build_array(
  jsonb_build_object('data', current_date + 3, 'descricao', 'CREDITO CARTAO', 'valor', 1902),
  jsonb_build_object('data', current_date + 3, 'descricao', 'DEBITO DE 98', 'valor', -98)));
SELECT is((SELECT candidatos -> 0 ->> 'id' FROM public.extrato_fila(pg_temp.r('c001')) WHERE valor = 1902), (SELECT id::text FROM v), 'o crédito líquido acha a venda');
SELECT is((SELECT jsonb_array_length(candidatos) FROM public.extrato_fila(pg_temp.r('c001')) WHERE valor = -98), 0, 'a taxa não vira par de um débito');
SELECT results_eq($$SELECT DISTINCT valor, taxa FROM public.extrato_buscar_lancamentos(pg_temp.mov('CREDITO CARTAO'), '1902')$$, $$VALUES (2000::numeric, 98.00)$$, 'a busca acha pelo líquido e traz a taxa');
SELECT lives_ok(format($$SELECT public.extrato_conciliar_varios(%L, jsonb_build_array(jsonb_build_object('alvo', %L::uuid, 'principal', 2000)))$$,
  pg_temp.mov('CREDITO CARTAO'), (SELECT id FROM v)), 'a soma sem a taxa bate com o banco');
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pago 98.00 viva', 'conciliar paga a taxa');
SELECT public.extrato_desfazer(pg_temp.mov('CREDITO CARTAO'));
SELECT is(pg_temp.taxa((SELECT id FROM v)), 'Pendente 98.00 viva', 'desfazer devolve');

-- Quem não vê dinheiro
SELECT pg_temp.como(pg_temp.r('0002')::text);
SELECT is((SELECT count(*)::int FROM public.maquininhas), 0, 'colaborador sem financeiro não vê maquininha');
SELECT throws_ok($$INSERT INTO public.maquininhas (empresa_id, nome) VALUES (pg_temp.r('00a1'), 'X')$$, '42501', NULL, 'nem cadastra');

-- Lembretes não falam da taxa
SELECT set_config('role', 'postgres', true);
SELECT public.gerar_notificacoes_ambient();
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE empresa_id = pg_temp.r('00a1') AND titulo LIKE 'A pagar: Taxa do cartão%'), 0, 'a taxa não vira lembrete de conta a pagar');
SELECT ok((SELECT count(*) > 0 FROM public.notificacoes WHERE empresa_id = pg_temp.r('00a1') AND titulo LIKE 'A receber:%'), 'a venda continua avisada');

SELECT * FROM finish();
ROLLBACK;
