-- SPEC 184: só quem edita o portal publica; o cliente lê só o publicado do próprio projeto.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(13);

INSERT INTO public.empresas (id, nome, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000184001', 'Empresa A', true, '{"projetos": true, "portal_cliente": true}'),
  ('00000000-0000-0000-0000-000000184002', 'Empresa B', true, '{"projetos": true, "portal_cliente": true}')
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('dddddddd-0000-0000-0000-000000184001', 'a184@test.com', '{}', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000184002', 'b184@test.com', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('dddddddd-0000-0000-0000-000000184001', '00000000-0000-0000-0000-000000184001', 'Ana', 'Ribeiro', 'a184@test.com', 'admin', true),
  ('dddddddd-0000-0000-0000-000000184002', '00000000-0000-0000-0000-000000184002', 'Bia', 'Souza', 'b184@test.com', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role,
  first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name;
INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('eeeeeeee-0000-0000-0000-000000184001', '00000000-0000-0000-0000-000000184001', 'Dono'),
  ('eeeeeeee-0000-0000-0000-000000184002', '00000000-0000-0000-0000-000000184001', 'Outro');
INSERT INTO public.projetos (id, empresa_id, nome, status, cliente_id, data_inicio) VALUES
  ('bbbbbbbb-0000-0000-0000-000000184001', '00000000-0000-0000-0000-000000184001', 'Projeto', 'Em andamento',
   'eeeeeeee-0000-0000-0000-000000184001', current_date);
INSERT INTO public.cliente_portal_accounts (cliente_id, empresa_id, nome, email, senha_hash, ativo, token_sessao, token_expira_em)
VALUES
  ('eeeeeeee-0000-0000-0000-000000184001', '00000000-0000-0000-0000-000000184001', 'Dono', 'dono184@test.com', 'x', true,
   encode(digest('t184-dono', 'sha256'), 'hex'), now() + interval '1 day'),
  ('eeeeeeee-0000-0000-0000-000000184002', '00000000-0000-0000-0000-000000184001', 'Outro', 'outro184@test.com', 'x', true,
   encode(digest('t184-outro', 'sha256'), 'hex'), now() + interval '1 day');

SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000184001","role":"authenticated"}', true);
SET LOCAL role authenticated;
SELECT throws_ok($$ SELECT public.projeto_atualizacao_salvar('bbbbbbbb-0000-0000-0000-000000184001', '  ') $$,
  'P0001', 'Escreva o texto da atualização', 'texto vazio não passa');
SELECT lives_ok($$ SELECT public.projeto_atualizacao_salvar('bbbbbbbb-0000-0000-0000-000000184001', 'v1') $$, 'guarda rascunho');
SELECT lives_ok($$ SELECT public.projeto_atualizacao_salvar('bbbbbbbb-0000-0000-0000-000000184001', 'v2') $$, 'regrava o mesmo rascunho');
SELECT is((SELECT string_agg(texto, ',') FROM public.projeto_atualizacoes), 'v2', 'um rascunho por projeto');
SELECT throws_ok($$ UPDATE public.projeto_atualizacoes SET texto = 'x' $$, '42501', NULL, 'sem escrita direta');

SET LOCAL role anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT is((SELECT count(*)::int FROM public.portal_listar_atualizacoes('t184-dono', 'bbbbbbbb-0000-0000-0000-000000184001')), 0,
  'rascunho não aparece para o cliente');

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000184002","role":"authenticated"}', true);
SELECT throws_ok($$ SELECT public.projeto_atualizacao_salvar('bbbbbbbb-0000-0000-0000-000000184001', 'invasor', true) $$,
  '42501', 'projeto não encontrado', 'outra empresa não publica');
SELECT is((SELECT count(*)::int FROM public.projeto_atualizacoes), 0, 'outra empresa não lê');

SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000184001","role":"authenticated"}', true);
CREATE TEMP TABLE pub AS SELECT public.projeto_atualizacao_salvar('bbbbbbbb-0000-0000-0000-000000184001', 'v3', true) AS id;
SELECT is((SELECT publicada_por_nome FROM public.projeto_atualizacoes WHERE id = (SELECT id FROM pub)), 'Ana Ribeiro',
  'registra quem publicou');

SET LOCAL role anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT is((SELECT texto FROM public.portal_listar_atualizacoes('t184-dono', 'bbbbbbbb-0000-0000-0000-000000184001')), 'v3',
  'o dono do projeto lê o publicado');
SELECT is((SELECT count(*)::int FROM public.portal_listar_atualizacoes('t184-outro', 'bbbbbbbb-0000-0000-0000-000000184001')), 0,
  'outro cliente não lê');

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000184001","role":"authenticated"}', true);
SELECT lives_ok($$ SELECT public.projeto_atualizacao_retirar((SELECT id FROM pub)) $$, 'retira do portal');
SET LOCAL role anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT is((SELECT count(*)::int FROM public.portal_listar_atualizacoes('t184-dono', 'bbbbbbbb-0000-0000-0000-000000184001')), 0,
  'retirada some do portal');
SELECT * FROM finish();
ROLLBACK;
