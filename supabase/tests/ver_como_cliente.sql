-- SPEC 200: a prévia do portal lê o que o cliente lê e não grava nada.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(18);

INSERT INTO public.empresas (id, nome, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000198001', 'Empresa A', true, '{"projetos": true, "portal_cliente": true}'),
  ('00000000-0000-0000-0000-000000198002', 'Empresa B', true, '{"projetos": true, "portal_cliente": true}')
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('dddddddd-0000-0000-0000-000000198001', 'a198@test.com', '{}', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000198002', 'b198@test.com', '{}', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000198003', 'c198@test.com', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('dddddddd-0000-0000-0000-000000198001', '00000000-0000-0000-0000-000000198001', 'Ana', 'R', 'a198@test.com', 'admin', true),
  ('dddddddd-0000-0000-0000-000000198002', '00000000-0000-0000-0000-000000198002', 'Bia', 'S', 'b198@test.com', 'admin', true),
  ('dddddddd-0000-0000-0000-000000198003', '00000000-0000-0000-0000-000000198001', 'Cau', 'T', 'c198@test.com', 'coordenador', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('eeeeeeee-0000-0000-0000-000000198001', '00000000-0000-0000-0000-000000198001', 'Dono'),
  ('eeeeeeee-0000-0000-0000-000000198002', '00000000-0000-0000-0000-000000198001', 'Outro');
INSERT INTO public.projetos (id, empresa_id, nome, status, cliente_id, data_inicio) VALUES
  ('bbbbbbbb-0000-0000-0000-000000198001', '00000000-0000-0000-0000-000000198001', 'Do dono', 'Em andamento',
   'eeeeeeee-0000-0000-0000-000000198001', current_date),
  ('bbbbbbbb-0000-0000-0000-000000198002', '00000000-0000-0000-0000-000000198001', 'Do outro', 'Em andamento',
   'eeeeeeee-0000-0000-0000-000000198002', current_date);
INSERT INTO public.portal_entregas (id, empresa_id, projeto_id, titulo, tipo, status) VALUES
  ('aaaaaaaa-0000-0000-0000-000000198001', '00000000-0000-0000-0000-000000198001',
   'bbbbbbbb-0000-0000-0000-000000198001', 'Planta', 'aprovacao', 'pendente');
INSERT INTO public.cliente_portal_accounts (cliente_id, empresa_id, nome, email, senha_hash, ativo, token_sessao, token_expira_em)
VALUES ('eeeeeeee-0000-0000-0000-000000198001', '00000000-0000-0000-0000-000000198001', 'Dono', 'dono198@test.com', 'x', true,
  encode(digest('t198-dono', 'sha256'), 'hex'), now() + interval '1 day');

-- Quem pode abrir.
SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000198002","role":"authenticated"}', true);
SET LOCAL role authenticated;
SELECT throws_ok($$ SELECT public.portal_iniciar_previa('eeeeeeee-0000-0000-0000-000000198001') $$, 'P0002', NULL,
  'outra empresa não abre a prévia');
SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000198003","role":"authenticated"}', true);
SELECT throws_ok($$ SELECT public.portal_iniciar_previa('eeeeeeee-0000-0000-0000-000000198001') $$, '42501', NULL,
  'coordenador sem acesso ao financeiro não abre: o portal mostra valores');
SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000198001","role":"authenticated","client_id":"app"}', true);
SELECT throws_ok($$ SELECT public.portal_iniciar_previa('eeeeeeee-0000-0000-0000-000000198001') $$, '42501', NULL,
  'app externo não abre');
SELECT set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000198001","role":"authenticated"}', true);
SELECT set_config('pgtap.t', public.portal_iniciar_previa('eeeeeeee-0000-0000-0000-000000198001'), true);
SELECT throws_ok($$ SELECT * FROM seguranca.portal_previas $$, '42501', NULL, 'o registro não é lido pela API');

-- O que a prévia lê.
SET LOCAL role anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT throws_ok($$ SELECT public.portal_iniciar_previa('eeeeeeee-0000-0000-0000-000000198001') $$, '42501', NULL, 'anônimo não abre');
SELECT is(public.portal_verify_session(current_setting('pgtap.t')) ->> 'previa', 'true', 'a sessão se declara prévia');
SELECT is(public.portal_verify_session(current_setting('pgtap.t')) ->> 'new_token', NULL, 'e não troca de token');
SELECT is((SELECT string_agg(j ->> 'projeto_nome', ',') FROM public.get_cliente_projetos(current_setting('pgtap.t')) j), 'Do dono',
  'vê só os projetos daquele cliente');
SELECT is(public.get_cliente_projeto_detail('bbbbbbbb-0000-0000-0000-000000198001', current_setting('pgtap.t')) ->> 'projeto_nome',
  'Do dono', 'abre o projeto');
SELECT is((SELECT count(*)::int FROM public.portal_listar_solicitacoes(current_setting('pgtap.t'))), 1, 'vê a solicitação');

-- O que ela não grava.
SELECT ok(public.portal_verify_session_readonly(current_setting('pgtap.t')) IS NULL, 'função que grava não reconhece a prévia');
SELECT throws_ok($$ SELECT public.portal_aprovar_entrega(current_setting('pgtap.t'), 'aaaaaaaa-0000-0000-0000-000000198001') $$,
  NULL, NULL, 'não aprova');
SELECT throws_ok($$ SELECT public.portal_solicitar_revisao_entrega(current_setting('pgtap.t'), 'aaaaaaaa-0000-0000-0000-000000198001', 'x') $$,
  NULL, NULL, 'não pede revisão');
SELECT throws_ok($$ SELECT public.portal_enviar_mensagem(current_setting('pgtap.t'), 'oi', 'bbbbbbbb-0000-0000-0000-000000198001') $$,
  NULL, NULL, 'não manda mensagem em nome do cliente');
SELECT throws_ok($$ SELECT public.portal_change_password(current_setting('pgtap.t'), 'a', 'SenhaNova#2026') $$, NULL, NULL,
  'não troca a senha do cliente');

RESET role;
SELECT is((SELECT status FROM public.portal_entregas WHERE id = 'aaaaaaaa-0000-0000-0000-000000198001'), 'pendente', 'a solicitação segue pendente');
SELECT ok((SELECT ultimo_acesso IS NULL AND token_sessao = encode(digest('t198-dono', 'sha256'), 'hex')
  FROM public.cliente_portal_accounts WHERE email = 'dono198@test.com'), 'não conta como acesso do cliente nem o derruba');
UPDATE seguranca.portal_previas SET expira_em = now() - interval '1 second';
SELECT ok(public.portal_sessao_leitura(current_setting('pgtap.t')) IS NULL, 'vence e deixa de ler');

SELECT * FROM finish();
ROLLBACK;
