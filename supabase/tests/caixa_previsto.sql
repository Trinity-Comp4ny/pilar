-- pgTAP: previsão de caixa (SPEC 181).
-- Cobre: saldo por dia; cartão conta uma vez só; vencido a pagar entra hoje e a receber fica fora;
-- pago, cancelado e fora da janela não contam; isolamento entre empresas e acesso ao financeiro.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(13);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
CREATE FUNCTION pg_temp.hoje() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date $$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a1810000-0000-0000-0000-0000000000a1', 'Empresa A 181', NULL, true, '{"financeiro": true}'),
  ('a1810000-0000-0000-0000-0000000000b1', 'Empresa B 181', NULL, true, '{"financeiro": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1810000-0000-0000-0000-000000000001', 'admin@a181.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1810000-0000-0000-0000-000000000003', 'admin@b181.test', '{}', 'authenticated', 'authenticated', now());
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1810000-0000-0000-0000-000000000001', 'a1810000-0000-0000-0000-0000000000a1', 'Dev', 'Local', 'admin@a181.test', 'admin', true),
  ('a1810000-0000-0000-0000-000000000003', 'a1810000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b181.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.contas (id, empresa_id, nome, banco, saldo_inicial) VALUES
  ('a1810000-0000-0000-0000-0000000000c1', 'a1810000-0000-0000-0000-0000000000a1', 'Conta', 'Banco', 1000);
INSERT INTO public.cartoes (id, empresa_id, nome, limite, tipo, dia_fechamento, dia_vencimento) VALUES
  ('a1810000-0000-0000-0000-0000000000d1', 'a1810000-0000-0000-0000-0000000000a1', 'Cartão', 5000, 'credito', 1, 10);
INSERT INTO public.faturas (id, empresa_id, cartao_id, mes_referencia, ano_referencia, data_inicio, data_fim, data_vencimento, valor_total, valor_pago, status) VALUES
  ('a1810000-0000-0000-0000-0000000000f1', 'a1810000-0000-0000-0000-0000000000a1', 'a1810000-0000-0000-0000-0000000000d1',
   1, 2026, pg_temp.hoje() - 30, pg_temp.hoje(), pg_temp.hoje() + 10, 300, 100, 'Parcial');
INSERT INTO public.despesas (empresa_id, descricao, valor, data_vencimento, status, cartao_id, fatura_id) VALUES
  ('a1810000-0000-0000-0000-0000000000a1', 'No cartão', 300, pg_temp.hoje() + 1, 'Pendente',
   'a1810000-0000-0000-0000-0000000000d1', 'a1810000-0000-0000-0000-0000000000f1');
INSERT INTO public.despesas (empresa_id, descricao, valor, data_vencimento, status) VALUES
  ('a1810000-0000-0000-0000-0000000000a1', 'Vencida', 50, pg_temp.hoje() - 40, 'Atrasado'),
  ('a1810000-0000-0000-0000-0000000000a1', 'Folha', 900, pg_temp.hoje() + 3, 'Pendente'),
  ('a1810000-0000-0000-0000-0000000000a1', 'Cancelada', 777, pg_temp.hoje() + 3, 'Cancelado'),
  ('a1810000-0000-0000-0000-0000000000a1', 'Longe', 777, pg_temp.hoje() + 56, 'Pendente');
INSERT INTO public.receitas (empresa_id, descricao, valor, data_vencimento, status) VALUES
  ('a1810000-0000-0000-0000-0000000000a1', 'Atrasada', 400, pg_temp.hoje() - 5, 'Atrasado'),
  ('a1810000-0000-0000-0000-0000000000a1', 'Parcela', 2000, pg_temp.hoje() + 5, 'Pendente');
SET LOCAL session_replication_role = 'origin';

SELECT pg_temp.como('a1810000-0000-0000-0000-000000000001');
SELECT set_config('role', 'authenticated', true);
CREATE TEMP TABLE r AS SELECT public.caixa_previsto() AS j;

SELECT is((SELECT (j->>'saldo_hoje')::numeric FROM r), 1000::numeric, 'parte do saldo das contas');
SELECT is((SELECT jsonb_array_length(j->'semanas') FROM r), 8, 'oito semanas');
SELECT is((SELECT (j#>>'{semanas,0,entra}')::numeric FROM r), 2000::numeric, 'só a parcela a vencer entra na primeira semana');
SELECT is((SELECT (j#>>'{semanas,0,sai}')::numeric FROM r), 950::numeric, 'folha mais a vencida, sem a compra do cartão');
SELECT is((SELECT (j#>>'{semanas,1,sai}')::numeric FROM r), 200::numeric, 'fatura entra só com o que falta pagar');
SELECT is((SELECT (j#>>'{semanas,0,saldo}')::numeric FROM r), 2050::numeric, 'saldo no fim da primeira semana');
SELECT is((SELECT (j#>>'{semanas,7,saldo}')::numeric FROM r), 1850::numeric, 'cancelada e fora da janela não contam');
SELECT is((SELECT (j#>>'{menor,saldo}')::numeric FROM r), 50::numeric, 'o menor saldo é o do dia, antes de a parcela entrar');
SELECT is((SELECT (j#>>'{menor,dia}')::date FROM r), pg_temp.hoje() + 3, 'no dia da folha');
SELECT is((SELECT (j#>>'{receber_vencido,valor}')::numeric FROM r), 400::numeric, 'a receber vencido volta à parte');
SELECT throws_ok('SELECT public.caixa_previsto(0)', 'P0001', NULL, 'janela inválida recusa');

SELECT pg_temp.como('a1810000-0000-0000-0000-000000000003');
SELECT is((SELECT (public.caixa_previsto()->>'saldo_hoje')::numeric), 0::numeric, 'outra empresa não vê saldo');
SELECT is((SELECT (public.caixa_previsto()#>>'{semanas,0,sai}')::numeric), 0::numeric, 'nem lançamentos');

SELECT * FROM finish();
ROLLBACK;
