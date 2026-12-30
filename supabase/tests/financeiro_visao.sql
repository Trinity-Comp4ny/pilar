-- pgTAP: painéis da Visão Geral do Financeiro (SPEC 224).
-- Cobre: faixas de vencimento e suas bordas; cartão conta uma vez só; período, projeto e cliente;
-- cancelado não conta; isolamento entre empresas.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(14);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
CREATE FUNCTION pg_temp.hoje() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date $$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a2240000-0000-0000-0000-0000000000a1', 'Empresa A 224', NULL, true, '{"financeiro": true}'),
  ('a2240000-0000-0000-0000-0000000000b1', 'Empresa B 224', NULL, true, '{"financeiro": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a2240000-0000-0000-0000-000000000001', 'admin@a224.test', '{}', 'authenticated', 'authenticated', now()),
  ('a2240000-0000-0000-0000-000000000003', 'admin@b224.test', '{}', 'authenticated', 'authenticated', now());
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a2240000-0000-0000-0000-000000000001', 'a2240000-0000-0000-0000-0000000000a1', 'Dev', 'Local', 'admin@a224.test', 'admin', true),
  ('a2240000-0000-0000-0000-000000000003', 'a2240000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b224.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.contas (id, empresa_id, nome, banco, saldo_inicial) VALUES
  ('a2240000-0000-0000-0000-0000000000c1', 'a2240000-0000-0000-0000-0000000000a1', 'Conta', 'Banco', 1000);
INSERT INTO public.cartoes (id, empresa_id, nome, limite, tipo, dia_fechamento, dia_vencimento) VALUES
  ('a2240000-0000-0000-0000-0000000000d1', 'a2240000-0000-0000-0000-0000000000a1', 'Cartão', 5000, 'credito', 1, 10);
INSERT INTO public.faturas (id, empresa_id, cartao_id, mes_referencia, ano_referencia, data_inicio, data_fim, data_vencimento, valor_total, valor_pago, status) VALUES
  ('a2240000-0000-0000-0000-0000000000f1', 'a2240000-0000-0000-0000-0000000000a1', 'a2240000-0000-0000-0000-0000000000d1',
   1, 2026, pg_temp.hoje() - 30, pg_temp.hoje(), pg_temp.hoje() + 10, 300, 100, 'Parcial');
INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('a2240000-0000-0000-0000-0000000000e1', 'a2240000-0000-0000-0000-0000000000a1', 'Construtora');
INSERT INTO public.projetos (id, empresa_id, nome, cliente_id) VALUES
  ('a2240000-0000-0000-0000-0000000000e2', 'a2240000-0000-0000-0000-0000000000a1', 'Edifício', 'a2240000-0000-0000-0000-0000000000e1');
INSERT INTO public.despesas (empresa_id, descricao, valor, data_vencimento, status, cartao_id, fatura_id) VALUES
  ('a2240000-0000-0000-0000-0000000000a1', 'No cartão', 300, pg_temp.hoje() + 1, 'Pendente',
   'a2240000-0000-0000-0000-0000000000d1', 'a2240000-0000-0000-0000-0000000000f1');
INSERT INTO public.despesas (empresa_id, descricao, valor, data_vencimento, status, projeto_id) VALUES
  ('a2240000-0000-0000-0000-0000000000a1', 'Vencida', 50, pg_temp.hoje() - 40, 'Atrasado', NULL),
  ('a2240000-0000-0000-0000-0000000000a1', 'Terceiro', 900, pg_temp.hoje() + 7, 'Pendente', 'a2240000-0000-0000-0000-0000000000e2'),
  ('a2240000-0000-0000-0000-0000000000a1', 'Cancelada', 777, pg_temp.hoje() + 3, 'Cancelado', 'a2240000-0000-0000-0000-0000000000e2'),
  ('a2240000-0000-0000-0000-0000000000a1', 'Longe', 70, pg_temp.hoje() + 61, 'Pendente', NULL);
INSERT INTO public.receitas (empresa_id, descricao, valor, data_vencimento, data_recebimento, status, projeto_id, cliente_id) VALUES
  ('a2240000-0000-0000-0000-0000000000a1', 'Atrasada', 400, pg_temp.hoje() - 5, NULL, 'Atrasado', NULL, NULL),
  ('a2240000-0000-0000-0000-0000000000a1', 'Parcela', 2000, pg_temp.hoje() + 8, NULL, 'Pendente',
   'a2240000-0000-0000-0000-0000000000e2', 'a2240000-0000-0000-0000-0000000000e1'),
  ('a2240000-0000-0000-0000-0000000000a1', 'Recebida', 100, pg_temp.hoje() - 2, pg_temp.hoje(), 'Recebido',
   'a2240000-0000-0000-0000-0000000000e2', 'a2240000-0000-0000-0000-0000000000e1');
SET LOCAL session_replication_role = 'origin';

SELECT pg_temp.como('a2240000-0000-0000-0000-000000000001');
SELECT set_config('role', 'authenticated', true);
CREATE TEMP TABLE r AS SELECT public.financeiro_visao() AS j;
CREATE TEMP TABLE p AS SELECT public.financeiro_visao(pg_temp.hoje(), pg_temp.hoje() + 8) AS j;

SELECT is((SELECT (j#>>'{vencimentos,0,receber}')::numeric FROM r), 400::numeric, 'a receber vencido');
SELECT is((SELECT (j#>>'{vencimentos,0,pagar}')::numeric FROM r), 50::numeric, 'a pagar vencido');
SELECT is((SELECT (j#>>'{vencimentos,1,pagar}')::numeric FROM r), 900::numeric, 'sétimo dia entra em 7 dias, sem a compra do cartão');
SELECT is((SELECT (j#>>'{vencimentos,2,receber}')::numeric FROM r), 2000::numeric, 'oitavo dia entra na faixa seguinte');
SELECT is((SELECT (j#>>'{vencimentos,2,pagar}')::numeric FROM r), 200::numeric, 'fatura entra só com o que falta pagar');
SELECT is((SELECT (j#>>'{vencimentos,4,pagar}')::numeric FROM r), 70::numeric, 'depois de 60 dias');
SELECT is((SELECT (j#>>'{projetos,0,receitas}')::numeric FROM r), 2100::numeric, 'receitas do projeto');
SELECT is((SELECT (j#>>'{projetos,0,despesas}')::numeric FROM r), 900::numeric, 'despesas do projeto, sem a cancelada');
SELECT is((SELECT (j#>>'{clientes,1,nome}') FROM r), 'Sem cliente', 'receita sem cliente aparece como tal');
SELECT is((SELECT (j#>>'{vencido,receber}')::numeric FROM p), 0::numeric, 'vencido fora do período não conta');
SELECT is((SELECT (j#>>'{projetos,0,receitas}')::numeric FROM p), 2100::numeric, 'recebida entra pela data do recebimento');
SELECT is((SELECT (j#>>'{contas,0,saldo}')::numeric FROM r), 1000::numeric, 'saldo da conta');

SELECT pg_temp.como('a2240000-0000-0000-0000-000000000003');
SELECT is((SELECT public.financeiro_visao()->'contas'), '[]'::jsonb, 'outra empresa não vê contas');
SELECT is((SELECT public.financeiro_visao()->'clientes'), '[]'::jsonb, 'nem receitas');

SELECT * FROM finish();
ROLLBACK;
