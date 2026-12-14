-- pgTAP: notificação do sistema (Web Push), migration 20261235840000.
--
-- Cobre: cada um só vê e grava o próprio aparelho; o mesmo navegador passa de uma
-- conta para outra sem a anterior seguir recebendo; e quais notificações saem por push
-- (preferência, padrão por categoria, menção, quem não tem aparelho).

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(11);

CREATE OR REPLACE FUNCTION pg_temp.como(p_user uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- ── Fixture ──────────────────────────────────────────────────────────────────
INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed) VALUES
  ('00000000-0000-0000-0000-0000000b7001', 'Empresa Push', NULL, TRUE)
ON CONFLICT (id) DO NOTHING;

SET LOCAL session_replication_role = 'replica';

INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('b7000000-0000-0000-0000-00000000000a', 'ana-push@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('b7000000-0000-0000-0000-00000000000b', 'bia-push@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('b7000000-0000-0000-0000-00000000000c', 'caio-push@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('b7000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000b7001', 'Ana', 'Push', 'ana-push@test.com', 'user', TRUE),
  ('b7000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000b7001', 'Bia', 'Push', 'bia-push@test.com', 'user', TRUE),
  ('b7000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000b7001', 'Caio', 'Push', 'caio-push@test.com', 'user', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id;

SET LOCAL session_replication_role = 'origin';

-- ── RLS: cada um grava e vê só o próprio aparelho ────────────────────────────
SELECT pg_temp.como('b7000000-0000-0000-0000-00000000000a');
SET LOCAL ROLE authenticated;

SELECT lives_ok(
  $$ INSERT INTO public.push_inscricoes (user_id, empresa_id, endpoint, p256dh, auth)
     VALUES ('b7000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000b7001',
             'https://fcm.googleapis.com/fcm/send/navegador-1', 'k', 'a') $$,
  'Ana inscreve o próprio navegador'
);

SELECT throws_ok(
  $$ INSERT INTO public.push_inscricoes (user_id, empresa_id, endpoint, p256dh, auth)
     VALUES ('b7000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000b7001',
             'https://fcm.googleapis.com/fcm/send/forjado', 'k', 'a') $$,
  '42501', NULL,
  'Ana não inscreve aparelho em nome da Bia'
);

SELECT throws_ok(
  $$ UPDATE public.push_inscricoes SET p256dh = 'x' $$,
  '42501', NULL,
  'Sem UPDATE pelo cliente'
);

RESET ROLE;

-- Caio também tem um aparelho (para a Ana não enxergar).
INSERT INTO public.push_inscricoes (user_id, empresa_id, endpoint, p256dh, auth) VALUES
  ('b7000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000b7001',
   'https://updates.push.services.mozilla.com/wpush/v2/caio', 'k', 'a');

SELECT pg_temp.como('b7000000-0000-0000-0000-00000000000a');
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT count(*)::int FROM public.push_inscricoes),
  1,
  'Ana só vê o próprio aparelho'
);
RESET ROLE;

-- ── Mesmo navegador, outra conta: a anterior perde o aparelho ────────────────
SELECT pg_temp.como('b7000000-0000-0000-0000-00000000000b');
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $$ INSERT INTO public.push_inscricoes (user_id, empresa_id, endpoint, p256dh, auth)
     VALUES ('b7000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000b7001',
             'https://fcm.googleapis.com/fcm/send/navegador-1', 'k2', 'a2') $$,
  'Bia ativa no navegador que era da Ana'
);
RESET ROLE;

SELECT is(
  (SELECT user_id FROM public.push_inscricoes WHERE endpoint = 'https://fcm.googleapis.com/fcm/send/navegador-1'),
  'b7000000-0000-0000-0000-00000000000b'::uuid,
  'O navegador fica só com a Bia: a Ana não recebe mais aviso nele'
);

-- ── Quem sai por push ────────────────────────────────────────────────────────
-- Bia tem aparelho; Ana não tem mais.
INSERT INTO public.notificacao_preferencias (user_id, empresa_id, categoria, in_app, push) VALUES
  ('b7000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000b7001', 'financeiro', true, false);

INSERT INTO public.notificacoes (id, empresa_id, destinatario_id, tipo, categoria, severidade, titulo) VALUES
  ('b7000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000b7001', 'b7000000-0000-0000-0000-00000000000b', 'orcamento_excedido', 'obra', 'high', 'Obra passou do orçamento'),
  ('b7000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b7001', 'b7000000-0000-0000-0000-00000000000b', 'tarefa_atribuida', 'tarefa', 'medium', 'Tarefa nova'),
  ('b7000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b7001', 'b7000000-0000-0000-0000-00000000000b', 'mencao_comentario', 'tarefa', 'medium', 'Você foi mencionada'),
  ('b7000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-0000000b7001', 'b7000000-0000-0000-0000-00000000000b', 'parcela_vence', 'financeiro', 'high', 'Parcela vence amanhã'),
  ('b7000000-0000-0000-0000-0000000000e5', '00000000-0000-0000-0000-0000000b7001', 'b7000000-0000-0000-0000-00000000000a', 'orcamento_excedido', 'obra', 'high', 'Obra passou do orçamento');

SELECT ok(
  'b7000000-0000-0000-0000-0000000000e1'::uuid = ANY (public.notificacoes_elegiveis_push(ARRAY['b7000000-0000-0000-0000-0000000000e1']::uuid[])),
  'Obra sai por push por padrão'
);

SELECT is(
  cardinality(public.notificacoes_elegiveis_push(ARRAY['b7000000-0000-0000-0000-0000000000e2']::uuid[])),
  0,
  'Tarefa não sai por push por padrão'
);

SELECT is(
  cardinality(public.notificacoes_elegiveis_push(ARRAY['b7000000-0000-0000-0000-0000000000e3']::uuid[])),
  1,
  'Menção sai por push mesmo sendo de tarefa'
);

SELECT is(
  cardinality(public.notificacoes_elegiveis_push(ARRAY['b7000000-0000-0000-0000-0000000000e4', 'b7000000-0000-0000-0000-0000000000e5']::uuid[])),
  0,
  'Categoria desligada e destinatário sem aparelho não saem'
);

-- ── Ninguém de fora chama a seleção ──────────────────────────────────────────
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.notificacoes_elegiveis_push(uuid[])', 'EXECUTE'),
  'authenticated não executa notificacoes_elegiveis_push'
);

SELECT * FROM finish();
ROLLBACK;
