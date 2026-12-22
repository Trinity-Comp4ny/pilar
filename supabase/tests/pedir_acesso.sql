-- pgTAP: pedir_acesso (SPEC 191; migration 20261267000000).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(9);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed)
VALUES ('a1910000-0000-0000-0000-0000000000e1', 'Empresa 191', NULL, TRUE),
       ('a1910000-0000-0000-0000-0000000000e2', 'Vizinha 191', NULL, TRUE);
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role)
SELECT ('a1910000-0000-0000-0000-00000000000' || n)::uuid, 'p191_' || n || '@test.com', '{}'::jsonb, 'authenticated', 'authenticated'
FROM generate_series(1, 4) n;
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed, desativado_em)
VALUES
  ('a1910000-0000-0000-0000-000000000001', 'a1910000-0000-0000-0000-0000000000e1', 'Ana', 'Lima', 'p191_1@test.com', 'user', TRUE, NULL),
  ('a1910000-0000-0000-0000-000000000002', 'a1910000-0000-0000-0000-0000000000e1', 'Beto', 'Admin', 'p191_2@test.com', 'admin', TRUE, NULL),
  ('a1910000-0000-0000-0000-000000000003', 'a1910000-0000-0000-0000-0000000000e2', 'Caio', 'Vizinho', 'p191_3@test.com', 'admin', TRUE, NULL),
  ('a1910000-0000-0000-0000-000000000004', 'a1910000-0000-0000-0000-0000000000e1', 'Davi', 'Saiu', 'p191_4@test.com', 'admin', TRUE, now())
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, first_name = EXCLUDED.first_name,
  last_name = EXCLUDED.last_name, role = EXCLUDED.role, desativado_em = EXCLUDED.desativado_em;

SELECT ok(NOT has_function_privilege('anon', 'public.pedir_acesso(text)', 'EXECUTE'), 'anon não executa');

SELECT set_config('request.jwt.claims', '{"sub":"a1910000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SELECT set_config('role', 'authenticated', true);
SELECT is(public.pedir_acesso('financeiro'), 1, 'avisa só o admin ativo da própria empresa');
SELECT throws_ok($$ SELECT public.pedir_acesso('financeiro') $$, 'P0001', NULL, 'uma vez por dia por área');
SELECT is(public.pedir_acesso('leads'), 1, 'outra área pode ser pedida');
SELECT throws_ok($$ SELECT public.pedir_acesso('<b>x</b>') $$, '22023', NULL, 'área fora da lista é recusada');

SELECT set_config('role', 'postgres', true);
SELECT is((SELECT titulo FROM public.notificacoes WHERE tipo = 'pedido_acesso_financeiro' AND destinatario_id = 'a1910000-0000-0000-0000-000000000002'),
  'Ana Lima pediu acesso a Financeiro', 'o aviso diz quem e o quê');
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE tipo LIKE 'pedido_acesso_%' AND destinatario_id IN
  ('a1910000-0000-0000-0000-000000000003', 'a1910000-0000-0000-0000-000000000004')), 0, 'vizinho e desativado não recebem');
SELECT is((SELECT role::text FROM public.profiles WHERE id = 'a1910000-0000-0000-0000-000000000001'), 'user', 'pedir não muda o papel');

SELECT set_config('request.jwt.claims', '{"sub":"a1910000-0000-0000-0000-000000000009","role":"authenticated"}', true);
SELECT set_config('role', 'authenticated', true);
SELECT throws_ok($$ SELECT public.pedir_acesso('leads') $$, '42501', NULL, 'sem empresa ativa não pede');
SELECT * FROM finish();
ROLLBACK;
