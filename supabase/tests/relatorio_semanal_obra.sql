-- SPEC 200: o relatório da obra só sai pela mão de quem edita o portal, só chega ao cliente dela, e
-- "aberto" só conta quando foi o cliente que abriu.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(12);

INSERT INTO public.empresas (id, nome, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000199001', 'Empresa A', true, '{"obras": true, "portal_cliente": true}'),
  ('00000000-0000-0000-0000-000000199002', 'Empresa B', true, '{"obras": true, "portal_cliente": true}')
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('dddddddd-0000-0000-0000-000000199001', 'a199@test.com', '{}', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000199002', 'b199@test.com', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('dddddddd-0000-0000-0000-000000199001', '00000000-0000-0000-0000-000000199001', 'Ana', 'R', 'a199@test.com', 'admin', true),
  ('dddddddd-0000-0000-0000-000000199002', '00000000-0000-0000-0000-000000199002', 'Bia', 'S', 'b199@test.com', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('eeeeeeee-0000-0000-0000-000000199001', '00000000-0000-0000-0000-000000199001', 'Dono'),
  ('eeeeeeee-0000-0000-0000-000000199002', '00000000-0000-0000-0000-000000199001', 'Outro');
INSERT INTO public.obras (id, empresa_id, nome, cliente_id, modelo_cobranca, visivel_portal, created_by) VALUES
  ('bbbbbbbb-0000-0000-0000-000000199001', '00000000-0000-0000-0000-000000199001', 'No portal',
   'eeeeeeee-0000-0000-0000-000000199001', 'administracao', true, 'dddddddd-0000-0000-0000-000000199001');
INSERT INTO public.cliente_portal_accounts (cliente_id, empresa_id, nome, email, senha_hash, ativo, token_sessao, token_expira_em)
VALUES
  ('eeeeeeee-0000-0000-0000-000000199001', '00000000-0000-0000-0000-000000199001', 'Dono', 'dono199@test.com', 'x', true,
   encode(digest('t199-dono', 'sha256'), 'hex'), now() + interval '1 day'),
  ('eeeeeeee-0000-0000-0000-000000199002', '00000000-0000-0000-0000-000000199001', 'Outro', 'outro199@test.com', 'x', true,
   encode(digest('t199-outro', 'sha256'), 'hex'), now() + interval '1 day');

SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000199002","role":"authenticated"}', true);
SET LOCAL role authenticated;
SELECT throws_ok($$ SELECT public.obra_relatorio_salvar('bbbbbbbb-0000-0000-0000-000000199001', 'x', true) $$, '42501', NULL,
  'outra empresa não escreve');
SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000199001","role":"authenticated"}', true);
SELECT lives_ok($$ SELECT public.obra_relatorio_salvar('bbbbbbbb-0000-0000-0000-000000199001', 'v1') $$, 'guarda rascunho');
SELECT lives_ok($$ SELECT public.obra_relatorio_salvar('bbbbbbbb-0000-0000-0000-000000199001', 'v2') $$, 'regrava o mesmo');
SELECT is((SELECT string_agg(texto, ',') FROM public.projeto_atualizacoes), 'v2', 'um rascunho por obra');
RESET role;
UPDATE public.obras SET visivel_portal = false WHERE id = 'bbbbbbbb-0000-0000-0000-000000199001';
SET LOCAL role authenticated;
SELECT throws_ok($$ SELECT public.obra_relatorio_salvar('bbbbbbbb-0000-0000-0000-000000199001', 'x', true) $$, 'P0001',
  'Esta obra não aparece no portal do cliente', 'obra fora do portal não publica');
RESET role;
UPDATE public.obras SET visivel_portal = true WHERE id = 'bbbbbbbb-0000-0000-0000-000000199001';
SET LOCAL role authenticated;
SELECT is((SELECT count(*)::int FROM public.portal_listar_relatorios_obra('t199-dono', 'bbbbbbbb-0000-0000-0000-000000199001')), 0,
  'o cliente não vê rascunho');
SELECT lives_ok($$ SELECT public.obra_relatorio_salvar('bbbbbbbb-0000-0000-0000-000000199001', 'v3', true) $$, 'publica');

SELECT set_config('pgtap.t', public.portal_iniciar_previa('eeeeeeee-0000-0000-0000-000000199001'), true);
SELECT is((SELECT count(*)::int FROM public.portal_listar_relatorios_obra(current_setting('pgtap.t'), 'bbbbbbbb-0000-0000-0000-000000199001')), 1,
  'a prévia lê');
SELECT ok((SELECT vista_em IS NULL FROM public.projeto_atualizacoes), 'e não conta como aberto pelo cliente');
SELECT is((SELECT count(*)::int FROM public.portal_listar_relatorios_obra('t199-outro', 'bbbbbbbb-0000-0000-0000-000000199001')), 0,
  'outro cliente não lê nem marca');
SELECT is((SELECT texto FROM public.portal_listar_relatorios_obra('t199-dono', 'bbbbbbbb-0000-0000-0000-000000199001')), 'v3', 'o dono lê');
SELECT ok((SELECT vista_em IS NOT NULL FROM public.projeto_atualizacoes), 'e aí consta como aberto');

SELECT * FROM finish();
ROLLBACK;
