-- pgTAP: fechamento gerencial (SPEC 185). Extrato por conta, competência x caixa, versão imutável, isolamento.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(18);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a1850000-0000-0000-0000-0000000000a1', 'Empresa A 185', NULL, true, '{"financeiro": true}'),
  ('a1850000-0000-0000-0000-0000000000b1', 'Empresa B 185', NULL, true, '{"financeiro": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1850000-0000-0000-0000-000000000001', 'admin@a185.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1850000-0000-0000-0000-000000000003', 'admin@b185.test', '{}', 'authenticated', 'authenticated', now());
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1850000-0000-0000-0000-000000000001', 'a1850000-0000-0000-0000-0000000000a1', 'Ana', 'Ribeiro', 'admin@a185.test', 'admin', true),
  ('a1850000-0000-0000-0000-000000000003', 'a1850000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b185.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role,
  first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name;
INSERT INTO public.contas (id, empresa_id, nome, banco, saldo_inicial, created_at) VALUES
  ('a1850000-0000-0000-0000-0000000000c1', 'a1850000-0000-0000-0000-0000000000a1', 'A cheia', 'Banco', 0, '2026-01-01'),
  ('a1850000-0000-0000-0000-0000000000c2', 'a1850000-0000-0000-0000-0000000000a1', 'B parcial', 'Banco', 0, '2026-01-01'),
  ('a1850000-0000-0000-0000-0000000000c3', 'a1850000-0000-0000-0000-0000000000a1', 'C sem extrato', 'Banco', 0, '2026-01-01'),
  ('a1850000-0000-0000-0000-0000000000c4', 'a1850000-0000-0000-0000-0000000000a1', 'D nova', 'Banco', 0, '2026-08-01');
INSERT INTO public.extrato_importacoes (id, empresa_id, conta_id, arquivo_nome, arquivo_hash, de, ate) VALUES
  ('a1850000-0000-0000-0000-0000000000e1', 'a1850000-0000-0000-0000-0000000000a1', 'a1850000-0000-0000-0000-0000000000c1', 'a.ofx', repeat('a', 64), '2026-06-03', '2026-06-12'),
  ('a1850000-0000-0000-0000-0000000000e2', 'a1850000-0000-0000-0000-0000000000a1', 'a1850000-0000-0000-0000-0000000000c1', 'b.ofx', repeat('b', 64), '2026-06-15', '2026-06-28'),
  ('a1850000-0000-0000-0000-0000000000e3', 'a1850000-0000-0000-0000-0000000000a1', 'a1850000-0000-0000-0000-0000000000c2', 'c.ofx', repeat('c', 64), '2026-06-01', '2026-06-20');
INSERT INTO public.extrato_movimentos (empresa_id, conta_id, importacao_id, data, descricao, valor, chave) VALUES
  ('a1850000-0000-0000-0000-0000000000a1', 'a1850000-0000-0000-0000-0000000000c2', 'a1850000-0000-0000-0000-0000000000e3', '2026-06-10', 'PIX', 50, 'k1');
INSERT INTO public.cartoes (id, empresa_id, nome, limite, tipo, dia_fechamento, dia_vencimento) VALUES
  ('a1850000-0000-0000-0000-0000000000d1', 'a1850000-0000-0000-0000-0000000000a1', 'Cartão', 5000, 'credito', 1, 10);
INSERT INTO public.receitas (empresa_id, descricao, valor, data_vencimento, data_recebimento, data_competencia, status, conta_id) VALUES
  ('a1850000-0000-0000-0000-0000000000a1', 'Recebida', 1000, '2026-06-10', '2026-06-11', NULL, 'Recebido', 'a1850000-0000-0000-0000-0000000000c1'),
  ('a1850000-0000-0000-0000-0000000000a1', 'De maio, paga em junho', 300, '2026-06-05', '2026-06-05', '2026-05-20', 'Recebido', NULL),
  ('a1850000-0000-0000-0000-0000000000a1', 'Vencida', 200, '2026-06-15', NULL, NULL, 'Atrasado', NULL),
  ('a1850000-0000-0000-0000-0000000000a1', 'Cancelada', 999, '2026-06-15', NULL, NULL, 'Cancelado', NULL);
INSERT INTO public.despesas (empresa_id, descricao, valor, data_vencimento, data_pagamento, status, conta_id, cartao_id, is_fatura_payment) VALUES
  ('a1850000-0000-0000-0000-0000000000a1', 'Aluguel', 400, '2026-06-05', '2026-06-05', 'Pago', 'a1850000-0000-0000-0000-0000000000c1', NULL, false),
  ('a1850000-0000-0000-0000-0000000000a1', 'Compra no cartão', 70, '2026-06-20', '2026-06-20', 'Pago', NULL, 'a1850000-0000-0000-0000-0000000000d1', false),
  ('a1850000-0000-0000-0000-0000000000a1', 'Fatura', 90, '2026-06-10', '2026-06-10', 'Pago', 'a1850000-0000-0000-0000-0000000000c1', NULL, true);
SET LOCAL session_replication_role = 'origin';

SELECT pg_temp.como('a1850000-0000-0000-0000-000000000001');
SELECT set_config('role', 'authenticated', true);
CREATE TEMP TABLE r AS SELECT public.fechamento_previa('2026-06-17') AS j;

SELECT is((SELECT string_agg(c->>'nome' || ':' || (c->>'situacao'), ',') FROM r, jsonb_array_elements(j->'contas') c),
  'A cheia:completo,B parcial:parcial,C sem extrato:ausente', 'situação do extrato por conta; conta criada depois não entra');
SELECT is((SELECT (j#>>'{contas,1,falta_de}') || '/' || (j#>>'{contas,1,falta_ate}') FROM r), '2026-06-21/2026-06-30', 'diz o período que falta');
SELECT is((SELECT (j#>>'{contas,1,a_conferir}')::int FROM r), 1, 'movimentação em aberto');
SELECT is((SELECT (j->>'receitas')::numeric FROM r), 1200::numeric, 'competência: inclui a não recebida, sem a de maio');
SELECT is((SELECT (j->>'despesas')::numeric FROM r), 470::numeric, 'competência: compra no cartão sim, fatura não');
SELECT is((SELECT (j->>'receitas_anterior')::numeric FROM r), 300::numeric, 'mês anterior');
SELECT is((SELECT (j->>'entrou')::numeric FROM r), 1300::numeric, 'caixa: o que entrou no mês');
SELECT is((SELECT (j->>'saiu')::numeric FROM r), 490::numeric, 'caixa: fatura sim, compra no cartão não');
SELECT is((SELECT (j->>'sem_conta')::int FROM r), 1, 'baixa sem conta');
SELECT is((SELECT (j#>>'{receber_vencido,valor}')::numeric FROM r), 200::numeric, 'vencido sem baixa');
SELECT is((SELECT (j->>'em_andamento')::boolean FROM r), false, 'mês passado está completo');
SELECT throws_ok($$ SELECT public.fechamento_previa((now() + interval '40 days')::date) $$, 'P0001', NULL, 'mês futuro recusa');

INSERT INTO public.fechamentos (mes, comentario) VALUES ('2026-06-17', '  Ok  '), ('2026-06-01', '');
SELECT is((SELECT string_agg(versao || ':' || COALESCE(comentario, '-') || ':' || gerado_por_nome, ',' ORDER BY versao) FROM public.fechamentos),
  '1:Ok:Ana Ribeiro,2:-:Ana Ribeiro', 'versões em sequência, com autoria');
SELECT is((SELECT (dados->>'receitas')::numeric FROM public.fechamentos WHERE versao = 1), 1200::numeric, 'guarda os números');
SELECT throws_ok($$ INSERT INTO public.fechamentos (mes, dados) VALUES ('2026-06-01', '{}') $$, '42501', NULL, 'número não vem de fora');
SELECT throws_ok($$ UPDATE public.fechamentos SET comentario = 'x' $$, '42501', NULL, 'versão não muda');

SELECT pg_temp.como('a1850000-0000-0000-0000-000000000003');
SELECT is((SELECT count(*)::int FROM public.fechamentos), 0, 'outra empresa não lê');
SELECT is((SELECT (public.fechamento_previa('2026-06-01')->>'receitas')::numeric), 0::numeric, 'outra empresa não soma');
SELECT * FROM finish();
ROLLBACK;
