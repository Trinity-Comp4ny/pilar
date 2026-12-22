-- Pagamento informado no portal: só o dono da parcela informa, informar não dá baixa,
-- e só quem edita o financeiro do escritório confirma ou recusa.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(27);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features, pix_chave) VALUES
  ('00000000-0000-0000-0000-0000000d1001', 'Empresa Pagto', NULL, TRUE, '{"projetos": true, "financeiro": true}'::jsonb, 'pix@seed.test'),
  ('00000000-0000-0000-0000-0000000d1002', 'Outra Empresa', NULL, TRUE, '{"projetos": true, "financeiro": true}'::jsonb, NULL)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features, pix_chave = EXCLUDED.pix_chave;

INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('dddddddd-0000-0000-0000-0000000d1001', 'socio_pagto@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-0000000d1002', 'membro_pagto@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-0000000d1003', 'outra_pagto@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('dddddddd-0000-0000-0000-0000000d1001', '00000000-0000-0000-0000-0000000d1001', 'Socio', 'P', 'socio_pagto@test.com', 'admin', TRUE),
  ('dddddddd-0000-0000-0000-0000000d1002', '00000000-0000-0000-0000-0000000d1001', 'Membro', 'P', 'membro_pagto@test.com', 'user', TRUE),
  ('dddddddd-0000-0000-0000-0000000d1003', '00000000-0000-0000-0000-0000000d1002', 'Outra', 'P', 'outra_pagto@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('eeeeeeee-0000-0000-0000-0000000d1001', '00000000-0000-0000-0000-0000000d1001', 'Cliente Dono'),
  ('eeeeeeee-0000-0000-0000-0000000d1002', '00000000-0000-0000-0000-0000000d1001', 'Outro Cliente');
INSERT INTO public.projetos (id, empresa_id, nome, status, cliente_id, valor_contrato, data_inicio)
VALUES ('bbbbbbbb-0000-0000-0000-0000000d1001', '00000000-0000-0000-0000-0000000d1001',
        'Edificio Pagto', 'Em andamento', 'eeeeeeee-0000-0000-0000-0000000d1001', 9000, current_date);
INSERT INTO public.contas (id, empresa_id, nome, banco) VALUES
  ('cccccccc-0000-0000-0000-0000000d1001', '00000000-0000-0000-0000-0000000d1001', 'Conta PJ', 'Banco'),
  ('cccccccc-0000-0000-0000-0000000d1002', '00000000-0000-0000-0000-0000000d1002', 'Conta alheia', 'Banco');
INSERT INTO public.receitas (id, empresa_id, projeto_id, cliente_id, descricao, valor, data_vencimento, status) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000d1001', '00000000-0000-0000-0000-0000000d1001', 'bbbbbbbb-0000-0000-0000-0000000d1001',
   'eeeeeeee-0000-0000-0000-0000000d1001', 'Parcela 1', 3000, current_date - 10, 'Atrasado'),
  ('aaaaaaaa-0000-0000-0000-0000000d1002', '00000000-0000-0000-0000-0000000d1001', 'bbbbbbbb-0000-0000-0000-0000000d1001',
   'eeeeeeee-0000-0000-0000-0000000d1001', 'Parcela 2', 3000, current_date + 20, 'Pendente'),
  ('aaaaaaaa-0000-0000-0000-0000000d1003', '00000000-0000-0000-0000-0000000d1001', 'bbbbbbbb-0000-0000-0000-0000000d1001',
   'eeeeeeee-0000-0000-0000-0000000d1001', 'Cancelada', 3000, current_date - 5, 'Cancelado');
INSERT INTO public.cliente_portal_accounts
  (cliente_id, empresa_id, nome, email, senha_hash, ativo, token_sessao, token_expira_em) VALUES
  ('eeeeeeee-0000-0000-0000-0000000d1001', '00000000-0000-0000-0000-0000000d1001', 'Maria Dona', 'dono.pagto@test.com',
   'x', true, encode(digest('token-pg-dono', 'sha256'), 'hex'), now() + interval '1 day'),
  ('eeeeeeee-0000-0000-0000-0000000d1002', '00000000-0000-0000-0000-0000000d1001', 'Outro', 'outro.pagto@test.com',
   'x', true, encode(digest('token-pg-outro', 'sha256'), 'hex'), now() + interval '1 day');

-- Atalho do teste: o que a edge function chama, com o service_role.
CREATE FUNCTION pg_temp.informar(p_token text, p_receita uuid, p_data date DEFAULT current_date - 2) RETURNS uuid
LANGUAGE sql AS $$ SELECT public.portal_registrar_pagamento_informado(p_token, p_receita, p_data, 'via Pix', 'x/y/z.pdf', 'z.pdf') $$;

-- Prévia do escritório (SPEC 200): lê as parcelas, mas não informa pagamento.
INSERT INTO seguranca.portal_previas (empresa_id, cliente_id, criada_por, token_hash, expira_em) VALUES
  ('00000000-0000-0000-0000-0000000d1001', 'eeeeeeee-0000-0000-0000-0000000d1001', 'dddddddd-0000-0000-0000-0000000d1001',
   encode(digest('token-pg-previa', 'sha256'), 'hex'), now() + interval '30 minutes');

-- ---- cliente do portal
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT set_config('role', 'anon', true);
SELECT is(json_array_length(public.portal_financeiro('token-pg-dono')->'parcelas'), 2, 'o dono vê as parcelas, sem a cancelada');
SELECT is(public.portal_financeiro('token-pg-dono')->>'pix_chave', 'pix@seed.test', 'e a chave Pix do escritório');
SELECT is(json_array_length(public.portal_financeiro('token-pg-outro')->'parcelas'), 0, 'outro cliente não vê');
SELECT is(json_array_length(public.portal_financeiro('token-pg-previa')->'parcelas'), 2, 'a prévia do escritório vê o mesmo');
SELECT throws_ok($$SELECT public.portal_financeiro('token-errado')$$, 'P0001', 'Sessão inválida ou expirada', 'sem sessão não lê');
SELECT throws_ok(
  $$SELECT public.portal_registrar_pagamento_informado('token-pg-dono', 'aaaaaaaa-0000-0000-0000-0000000d1001', current_date, NULL, 'p', 'n')$$,
  '42501', NULL, 'o navegador não registra direto, só a edge function');

SELECT set_config('role', 'service_role', true);
SELECT throws_ok($$SELECT pg_temp.informar('token-pg-outro', 'aaaaaaaa-0000-0000-0000-0000000d1001')$$,
  'P0001', 'Parcela não encontrada', 'outro cliente não informa parcela alheia');
SELECT throws_ok($$SELECT pg_temp.informar('token-pg-dono', 'aaaaaaaa-0000-0000-0000-0000000d1001', current_date + 3)$$,
  'P0001', 'A data do pagamento não pode ser no futuro', 'data futura é recusada');
SELECT throws_ok($$SELECT pg_temp.informar('token-pg-dono', 'aaaaaaaa-0000-0000-0000-0000000d1003')$$,
  'P0001', 'Esta parcela não está em aberto', 'parcela cancelada não recebe comprovante');
SELECT throws_ok($$SELECT pg_temp.informar('token-pg-previa', 'aaaaaaaa-0000-0000-0000-0000000d1001')$$,
  'P0001', 'Sessão inválida ou expirada', 'a prévia não informa pagamento');
SELECT lives_ok($$SELECT pg_temp.informar('token-pg-dono', 'aaaaaaaa-0000-0000-0000-0000000d1001')$$, 'o dono informa');
SELECT throws_ok($$SELECT pg_temp.informar('token-pg-dono', 'aaaaaaaa-0000-0000-0000-0000000d1001')$$,
  'P0001', 'O escritório já está conferindo o comprovante desta parcela', 'não informa duas vezes');

RESET role;
SELECT is((SELECT status::text FROM public.receitas WHERE id = 'aaaaaaaa-0000-0000-0000-0000000d1001'), 'Atrasado',
  'informar não dá baixa');
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE tipo = 'pagamento_informado'
    AND empresa_id = '00000000-0000-0000-0000-0000000d1001'), 1, 'só quem vê o financeiro é avisado');

CREATE TEMP TABLE t_informe AS SELECT id FROM public.pagamentos_informados
  WHERE receita_id = 'aaaaaaaa-0000-0000-0000-0000000d1001';
GRANT SELECT, UPDATE ON t_informe TO authenticated, service_role;

-- ---- escritório
SELECT set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-0000-0000-0000-0000000d1002', 'role', 'authenticated')::text, true);
SELECT set_config('role', 'authenticated', true);
SELECT is((SELECT count(*)::int FROM public.pagamentos_informados), 0, 'membro sem financeiro não vê o informe');
SELECT throws_ok($$SELECT public.rpc_decidir_pagamento_informado(id, true) FROM t_informe$$,
  '42501', NULL, 'nem decide');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-0000-0000-0000-0000000d1003', 'role', 'authenticated')::text, true);
SELECT is((SELECT count(*)::int FROM public.pagamentos_informados), 0, 'outra empresa não vê');
SELECT throws_ok($$SELECT public.rpc_decidir_pagamento_informado(id, true, NULL, 'cccccccc-0000-0000-0000-0000000d1002') FROM t_informe$$,
  'P0001', 'Pagamento informado não encontrado', 'outra empresa não decide');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-0000-0000-0000-0000000d1001', 'role', 'authenticated')::text, true);
SELECT throws_ok($$UPDATE public.pagamentos_informados SET status = 'confirmado'$$, '42501', NULL, 'nem o admin grava direto');
SELECT throws_ok($$SELECT public.rpc_decidir_pagamento_informado(id, false) FROM t_informe$$,
  'P0001', 'Explique ao cliente o motivo, em até 500 caracteres', 'recusar exige motivo');
SELECT lives_ok($$SELECT public.rpc_decidir_pagamento_informado(id, false, p_motivo => 'Comprovante de outra conta') FROM t_informe$$, 'recusa');

-- ---- reenvio depois da recusa
SELECT set_config('role', 'service_role', true);
SELECT is(public.portal_financeiro('token-pg-dono')->'parcelas'->0->'informe'->>'motivo_recusa', 'Comprovante de outra conta',
  'o cliente lê o motivo');
UPDATE t_informe SET id = pg_temp.informar('token-pg-dono', 'aaaaaaaa-0000-0000-0000-0000000d1001');

SELECT set_config('role', 'authenticated', true);
SELECT throws_ok($$SELECT public.rpc_decidir_pagamento_informado(id, true, NULL, 'cccccccc-0000-0000-0000-0000000d1002') FROM t_informe$$,
  'P0001', 'Escolha a conta em que o dinheiro entrou', 'conta de outra empresa não vale');
SELECT public.rpc_decidir_pagamento_informado(id, true, NULL, 'cccccccc-0000-0000-0000-0000000d1001') FROM t_informe;

RESET role;
SELECT is((SELECT r.status::text || ':' || (r.data_recebimento = current_date - 2)::text || ':' || (r.conta_id IS NOT NULL)::text || ':' || i.status
    FROM public.receitas r JOIN public.pagamentos_informados i ON i.id = (SELECT id FROM t_informe)
    WHERE r.id = i.receita_id),
  'Recebido:true:true:confirmado', 'confirmar dá baixa na data que o cliente pagou');

-- ---- baixa pelo caminho comum encerra a conferência
SELECT pg_temp.informar('token-pg-dono', 'aaaaaaaa-0000-0000-0000-0000000d1002');
UPDATE public.receitas SET status = 'Recebido' WHERE id = 'aaaaaaaa-0000-0000-0000-0000000d1002';
SELECT is((SELECT status FROM public.pagamentos_informados WHERE receita_id = 'aaaaaaaa-0000-0000-0000-0000000d1002'),
  'confirmado', 'a baixa na lista também encerra');
UPDATE public.receitas SET status = 'Pendente', data_recebimento = NULL WHERE id = 'aaaaaaaa-0000-0000-0000-0000000d1002';
SELECT is((SELECT status || ':' || (decidido_em IS NULL)::text FROM public.pagamentos_informados
    WHERE receita_id = 'aaaaaaaa-0000-0000-0000-0000000d1002'),
  'em_analise:true', 'desfazer a baixa devolve o comprovante para conferir');
SELECT is((SELECT public FROM storage.buckets WHERE id = 'comprovantes-pagamento'), false, 'bucket privado');

SELECT * FROM finish();
ROLLBACK;
