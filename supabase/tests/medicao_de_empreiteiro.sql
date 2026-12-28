-- pgTAP: medição de empreiteiro (SPEC 218).
--
-- Registrar não gasta nada. Aprovar lança a despesa (com a taxa de administração), guarda o que o
-- diário mostrava e só acontece uma vez. Excluir a despesa devolve a medição para conferência.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(24);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-0000000218a1', 'Empresa A medicao pgtap', NULL, TRUE, '{"projetos": true, "obras": true}'::jsonb),
  ('00000000-0000-0000-0000-0000000218b1', 'Empresa B medicao pgtap', NULL, TRUE, '{"projetos": true, "obras": true}'::jsonb);

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('66666666-0000-0000-0000-000000218001', 'med_a@pgtap.test', '{}'::jsonb, 'authenticated', 'authenticated', now()),
  ('66666666-0000-0000-0000-000000218002', 'med_b@pgtap.test', '{}'::jsonb, 'authenticated', 'authenticated', now()),
  ('66666666-0000-0000-0000-000000218003', 'med_c@pgtap.test', '{}'::jsonb, 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('66666666-0000-0000-0000-000000218001', '00000000-0000-0000-0000-0000000218a1', 'A', 'Admin', 'med_a@pgtap.test', 'admin', TRUE),
  ('66666666-0000-0000-0000-000000218002', '00000000-0000-0000-0000-0000000218b1', 'B', 'Admin', 'med_b@pgtap.test', 'admin', TRUE),
  ('66666666-0000-0000-0000-000000218003', '00000000-0000-0000-0000-0000000218a1', 'C', 'Equipe', 'med_c@pgtap.test', 'user', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

INSERT INTO public.obras (id, empresa_id, nome, status, modelo_cobranca, taxa_administracao_pct, created_by) VALUES
  ('77777777-0000-0000-0000-000000218001', '00000000-0000-0000-0000-0000000218a1', 'Obra A pgtap', 'em_andamento', 'administracao', 10,
   '66666666-0000-0000-0000-000000218001'),
  ('77777777-0000-0000-0000-000000218002', '00000000-0000-0000-0000-0000000218b1', 'Obra B pgtap', 'em_andamento', 'administracao', 10,
   '66666666-0000-0000-0000-000000218002');
INSERT INTO public.fornecedores (id, empresa_id, nome) VALUES
  ('99999999-0000-0000-0000-000000218001', '00000000-0000-0000-0000-0000000218a1', 'Empreiteira A pgtap'),
  ('99999999-0000-0000-0000-000000218002', '00000000-0000-0000-0000-0000000218b1', 'Empreiteira B pgtap');

-- Diário: 40 + 22 m² até 20/12, e mais 10 depois da data da medição. Escrita diferente, mesmo serviço.
INSERT INTO public.obra_rdo (id, empresa_id, obra_id, data) VALUES
  ('aaaaaaaa-0000-0000-0000-000000218001', '00000000-0000-0000-0000-0000000218a1', '77777777-0000-0000-0000-000000218001', '2026-12-10'),
  ('aaaaaaaa-0000-0000-0000-000000218002', '00000000-0000-0000-0000-0000000218a1', '77777777-0000-0000-0000-000000218001', '2026-12-20'),
  ('aaaaaaaa-0000-0000-0000-000000218003', '00000000-0000-0000-0000-0000000218a1', '77777777-0000-0000-0000-000000218001', '2026-12-27');
INSERT INTO public.obra_rdo_medicao (empresa_id, obra_id, rdo_id, item, quantidade, unidade) VALUES
  ('00000000-0000-0000-0000-0000000218a1', '77777777-0000-0000-0000-000000218001', 'aaaaaaaa-0000-0000-0000-000000218001', 'Reboco interno', 40, 'm²'),
  ('00000000-0000-0000-0000-0000000218a1', '77777777-0000-0000-0000-000000218001', 'aaaaaaaa-0000-0000-0000-000000218002', 'reboco  INTERNO', 22, 'm2'),
  ('00000000-0000-0000-0000-0000000218a1', '77777777-0000-0000-0000-000000218001', 'aaaaaaaa-0000-0000-0000-000000218003', 'Reboco interno', 10, 'm²');

CREATE OR REPLACE FUNCTION pg_temp.como(p_user uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  PERFORM set_config('role', 'authenticated', true);
END; $$;
CREATE OR REPLACE FUNCTION pg_temp.registrar(p_servico text, p_un text, p_qtd numeric)
RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.obra_medicao_empreiteiro
    (obra_id, fornecedor_id, servico, unidade, medido_ate, quantidade_cobrada, valor_unitario)
  VALUES ('77777777-0000-0000-0000-000000218001', '99999999-0000-0000-0000-000000218001', p_servico, p_un, '2026-12-20', p_qtd, 25)
  RETURNING id
$$;
CREATE TEMP TABLE _ids (nome text PRIMARY KEY, id uuid);
GRANT ALL ON _ids TO authenticated;

SELECT ok(NOT has_function_privilege('anon', 'public.rpc_obra_medicao_aprovar(uuid,numeric,date,text,boolean)', 'EXECUTE'),
  'visitante sem login não aprova');
SELECT ok(NOT has_table_privilege('anon', 'public.obra_medicao_empreiteiro', 'SELECT'), 'visitante sem login não lê');
SELECT ok(NOT has_column_privilege('authenticated', 'public.obra_medicao_empreiteiro', 'lancamento_id', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.obra_medicao_empreiteiro', 'quantidade_aprovada', 'INSERT'),
  'a aprovação não se escreve direto na tabela');

SELECT pg_temp.como('66666666-0000-0000-0000-000000218001');

INSERT INTO _ids VALUES ('primeira', pg_temp.registrar('Reboco interno', 'm²', 80));
SELECT is((SELECT empresa_id FROM public.obra_medicao_empreiteiro WHERE id = (SELECT id FROM _ids WHERE nome = 'primeira')),
  '00000000-0000-0000-0000-0000000218a1'::uuid, 'a medição nasce na empresa de quem registra');
SELECT is((SELECT count(*) FROM public.obra_conta_lancamento)::int, 0, 'registrar não lança despesa');

SELECT throws_ok(
  $$INSERT INTO public.obra_medicao_empreiteiro (obra_id, fornecedor_id, servico, unidade, medido_ate, quantidade_cobrada, valor_unitario)
    VALUES ('77777777-0000-0000-0000-000000218001', '99999999-0000-0000-0000-000000218002', 'Reboco', 'm²', '2026-12-20', 1, 1)$$,
  '42501', NULL, 'não aceita empreiteiro de outra empresa');
SELECT throws_ok(
  $$INSERT INTO public.obra_medicao_empreiteiro (obra_id, fornecedor_id, servico, unidade, medido_ate, quantidade_cobrada, valor_unitario)
    VALUES ('77777777-0000-0000-0000-000000218002', '99999999-0000-0000-0000-000000218001', 'Reboco', 'm²', '2026-12-20', 1, 1)$$,
  '42501', NULL, 'nem obra de outra empresa');
SELECT throws_ok($$SELECT public.rpc_obra_medicao_aprovar((SELECT id FROM _ids WHERE nome = 'primeira'), 0, '2026-12-22')$$,
  '22023', NULL, 'quantidade zero é recusada');

SELECT lives_ok($$SELECT public.rpc_obra_medicao_aprovar((SELECT id FROM _ids WHERE nome = 'primeira'), 62, '2026-12-22')$$, 'aprova');
SELECT is((SELECT (valor, quantidade, unidade, data, fornecedor_id)::text FROM public.obra_conta_lancamento),
  '(1550.00,62.000,m²,2026-12-22,99999999-0000-0000-0000-000000218001)', 'a despesa sai com a quantidade aprovada');
SELECT is((SELECT r.valor FROM public.receitas r JOIN public.obra_conta_lancamento l ON l.id = r.obra_lancamento_origem_id),
  155::numeric, 'a taxa de administração sai junto');
SELECT is((SELECT quantidade_diario FROM public.obra_medicao_empreiteiro WHERE id = (SELECT id FROM _ids WHERE nome = 'primeira')),
  62::numeric, 'guarda o que o diário media até a data');
SELECT throws_ok($$SELECT public.rpc_obra_medicao_aprovar((SELECT id FROM _ids WHERE nome = 'primeira'), 62, '2026-12-22')$$,
  '22023', NULL, 'não aprova duas vezes');

WITH u AS (UPDATE public.obra_medicao_empreiteiro SET valor_unitario = 1 RETURNING 1)
SELECT is((SELECT count(*) FROM u)::int, 0, 'aprovada não muda');
WITH d AS (DELETE FROM public.obra_medicao_empreiteiro RETURNING 1)
SELECT is((SELECT count(*) FROM d)::int, 0, 'nem é excluída');

-- Segunda cobrança do mesmo serviço: o diário já foi todo pago. Avisa, não bloqueia.
INSERT INTO _ids VALUES ('segunda', pg_temp.registrar('Reboco Interno', 'm2', 5));
SELECT lives_ok($$SELECT public.rpc_obra_medicao_aprovar((SELECT id FROM _ids WHERE nome = 'segunda'), 5, '2026-12-23')$$,
  'acima do diário também passa');
SELECT is((SELECT quantidade_diario FROM public.obra_medicao_empreiteiro WHERE id = (SELECT id FROM _ids WHERE nome = 'segunda')),
  0::numeric, 'e fica registrado que o diário não tinha saldo');
INSERT INTO _ids VALUES ('sem diario', pg_temp.registrar('Pintura', 'm²', 5));
SELECT public.rpc_obra_medicao_aprovar((SELECT id FROM _ids WHERE nome = 'sem diario'), 5, '2026-12-23');
SELECT is((SELECT quantidade_diario FROM public.obra_medicao_empreiteiro WHERE id = (SELECT id FROM _ids WHERE nome = 'sem diario')),
  NULL, 'serviço que o diário não mediu fica sem número');

-- Desfazer pela exclusão da despesa.
SELECT public.rpc_obra_despesa_excluir((SELECT lancamento_id FROM public.obra_medicao_empreiteiro
  WHERE id = (SELECT id FROM _ids WHERE nome = 'primeira')));
SELECT ok((SELECT lancamento_id IS NULL AND quantidade_aprovada IS NULL AND aprovado_em IS NULL
  FROM public.obra_medicao_empreiteiro WHERE id = (SELECT id FROM _ids WHERE nome = 'primeira')),
  'excluir a despesa reabre a medição');
SELECT lives_ok($$SELECT public.rpc_obra_medicao_aprovar((SELECT id FROM _ids WHERE nome = 'primeira'), 60, '2026-12-24')$$,
  'e ela pode ser aprovada de novo');

SELECT pg_temp.como('66666666-0000-0000-0000-000000218002');
SELECT is((SELECT count(*) FROM public.obra_medicao_empreiteiro)::int, 0, 'outra empresa não vê');
SELECT throws_ok($$SELECT public.rpc_obra_medicao_aprovar((SELECT id FROM _ids WHERE nome = 'segunda'), 1, '2026-12-24')$$,
  'P0002', NULL, 'nem aprova pelo id');

SELECT pg_temp.como('66666666-0000-0000-0000-000000218003');
SELECT is((SELECT count(*) FROM public.obra_medicao_empreiteiro)::int, 0, 'quem não vê o financeiro não vê a medição');
SELECT throws_ok($$SELECT public.rpc_obra_medicao_aprovar((SELECT id FROM _ids WHERE nome = 'segunda'), 1, '2026-12-24')$$,
  '42501', NULL, 'nem aprova');

SELECT * FROM finish();
ROLLBACK;
