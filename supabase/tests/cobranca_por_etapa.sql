-- pgTAP: cobrança por etapa (migration 20261235820000).
-- Cobre: soma de percentuais fecha 100; concluir gera o título com vencimento = conclusão + dias;
-- a última etapa leva o resto do arredondamento; concluir de novo é idempotente; outra empresa não mexe.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(9);

INSERT INTO public.empresas (id,nome,owner_id,onboarding_completed,features)
VALUES
 ('c5000000-0000-0000-0000-000000000001','Empresa A etapas',NULL,true,'{"projetos":true,"financeiro":true}'::jsonb),
 ('c5000000-0000-0000-0000-000000000002','Empresa B etapas',NULL,true,'{"projetos":true,"financeiro":true}'::jsonb);

INSERT INTO auth.users (id,email,raw_user_meta_data,aud,role)
VALUES
 ('c5000000-0000-0000-0000-000000000003','admin-a-etapas@test.invalid','{}'::jsonb,'authenticated','authenticated'),
 ('c5000000-0000-0000-0000-000000000004','admin-b-etapas@test.invalid','{}'::jsonb,'authenticated','authenticated');

INSERT INTO public.profiles (id,empresa_id,first_name,last_name,email,role,onboarding_completed)
VALUES
 ('c5000000-0000-0000-0000-000000000003','c5000000-0000-0000-0000-000000000001','Admin','A','admin-a-etapas@test.invalid','admin',true),
 ('c5000000-0000-0000-0000-000000000004','c5000000-0000-0000-0000-000000000002','Admin','B','admin-b-etapas@test.invalid','admin',true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

INSERT INTO public.projetos (id,empresa_id,nome,codigo_projeto,status,valor_contrato)
VALUES ('c5000000-0000-0000-0000-000000000005','c5000000-0000-0000-0000-000000000001','Projeto etapas','PRJ-ET','Em andamento',1000);

SELECT set_config('request.jwt.claims',
  json_build_object('sub','c5000000-0000-0000-0000-000000000003','role','authenticated')::text,true);
SELECT set_config('role','authenticated',true);

SELECT throws_ok(
  $$SELECT public.rpc_salvar_marcos_cobranca('c5000000-0000-0000-0000-000000000005',
    '[{"nome":"Entrada","percentual":30},{"nome":"Entrega","percentual":60}]'::jsonb)$$,
  '22023', NULL, 'soma diferente de 100% é recusada');

SELECT is(
  public.rpc_salvar_marcos_cobranca('c5000000-0000-0000-0000-000000000005',
    '[{"nome":"Entrada","percentual":33.33,"dias_para_pagar":5},{"nome":"Projeto","percentual":33.33,"prazo_limite":"2027-01-10"},{"nome":"Entrega","percentual":33.34}]'::jsonb),
  3, 'salva três etapas somando 100%');

SELECT is((SELECT count(*)::int FROM public.projeto_marcos_cobranca WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005'),
  3, 'o admin da empresa lê as etapas');

SELECT is((SELECT count(*)::int FROM public.receitas WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005'),
  0, 'etapa não concluída não gera receita');

SELECT lives_ok($$SELECT public.rpc_concluir_marco_cobranca(
  (SELECT id FROM public.projeto_marcos_cobranca WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005' AND ordem = 1), '2026-12-01')$$,
  'concluir a primeira etapa');

SELECT is((SELECT data_vencimento FROM public.receitas WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005'),
  '2026-12-06'::date, 'vencimento = conclusão + 5 dias');

SELECT is(public.rpc_concluir_marco_cobranca(
  (SELECT id FROM public.projeto_marcos_cobranca WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005' AND ordem = 1), '2026-12-20'),
  (SELECT receita_id FROM public.projeto_marcos_cobranca WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005' AND ordem = 1),
  'concluir de novo devolve o mesmo título, sem duplicar');

SELECT public.rpc_concluir_marco_cobranca(
  (SELECT id FROM public.projeto_marcos_cobranca WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005' AND ordem = 2), '2026-12-02');
SELECT public.rpc_concluir_marco_cobranca(
  (SELECT id FROM public.projeto_marcos_cobranca WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005' AND ordem = 3), '2026-12-03');
SELECT is((SELECT sum(valor) FROM public.receitas WHERE projeto_id = 'c5000000-0000-0000-0000-000000000005'),
  1000::numeric, 'a soma dos títulos bate com o contrato (a última leva o resto)');

SELECT set_config('request.jwt.claims',
  json_build_object('sub','c5000000-0000-0000-0000-000000000004','role','authenticated')::text,true);
SELECT throws_ok(
  $$SELECT public.rpc_salvar_marcos_cobranca('c5000000-0000-0000-0000-000000000005','[{"nome":"X","percentual":100}]'::jsonb)$$,
  'P0002', NULL, 'outra empresa não mexe nas etapas');

SELECT set_config('role','postgres',true);
SELECT * FROM finish();
ROLLBACK;
