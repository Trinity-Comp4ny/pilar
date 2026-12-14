-- pgTAP: agenda dos colegas (migration 20261235800000).
-- Cobre: padrão "ocupado" mascara o título; "detalhes" mostra; "ninguem" some; outra empresa
-- não vê nada; ninguém lê a própria agenda por esta função; modo inválido é recusado.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(8);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed)
VALUES ('a1650000-0000-0000-0000-0000000000a1', 'Empresa Colegas A', NULL, TRUE),
       ('a1650000-0000-0000-0000-0000000000a2', 'Empresa Colegas B', NULL, TRUE)
ON CONFLICT (id) DO NOTHING;

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at)
VALUES
  ('a1650000-0000-0000-0000-000000000001', 'ana@colegas.test', '{}'::jsonb, 'authenticated', 'authenticated', now()),
  ('a1650000-0000-0000-0000-000000000002', 'bia@colegas.test', '{}'::jsonb, 'authenticated', 'authenticated', now()),
  ('a1650000-0000-0000-0000-000000000003', 'caio@colegas.test', '{}'::jsonb, 'authenticated', 'authenticated', now()),
  ('a1650000-0000-0000-0000-000000000004', 'dora@outra.test', '{}'::jsonb, 'authenticated', 'authenticated', now())
ON CONFLICT (id) DO NOTHING;
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed)
VALUES
  ('a1650000-0000-0000-0000-000000000001', 'a1650000-0000-0000-0000-0000000000a1', 'Ana', 'A', 'ana@colegas.test', 'user', TRUE),
  ('a1650000-0000-0000-0000-000000000002', 'a1650000-0000-0000-0000-0000000000a1', 'Bia', 'B', 'bia@colegas.test', 'user', TRUE),
  ('a1650000-0000-0000-0000-000000000003', 'a1650000-0000-0000-0000-0000000000a1', 'Caio', 'C', 'caio@colegas.test', 'user', TRUE),
  ('a1650000-0000-0000-0000-000000000004', 'a1650000-0000-0000-0000-0000000000a2', 'Dora', 'D', 'dora@outra.test', 'user', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id;

-- Ana: padrão (ocupado). Bia: detalhes. Caio: ninguém. Dora: outra empresa, detalhes.
INSERT INTO public.google_agenda_conexoes (usuario_id, empresa_id, google_email, refresh_token_cifrado, compartilhamento)
VALUES
  ('a1650000-0000-0000-0000-000000000001', 'a1650000-0000-0000-0000-0000000000a1', 'ana@g.test', 'v1:x:y', DEFAULT),
  ('a1650000-0000-0000-0000-000000000002', 'a1650000-0000-0000-0000-0000000000a1', 'bia@g.test', 'v1:x:y', 'detalhes'),
  ('a1650000-0000-0000-0000-000000000003', 'a1650000-0000-0000-0000-0000000000a1', 'caio@g.test', 'v1:x:y', 'ninguem'),
  ('a1650000-0000-0000-0000-000000000004', 'a1650000-0000-0000-0000-0000000000a2', 'dora@g.test', 'v1:x:y', 'detalhes');

INSERT INTO public.agenda_eventos_google (empresa_id, usuario_id, google_evento_id, titulo, inicio, fim, descricao)
VALUES
  ('a1650000-0000-0000-0000-0000000000a1', 'a1650000-0000-0000-0000-000000000001', 'a1', 'Consulta médica', now() + interval '1 day', now() + interval '1 day 1 hour', 'segredo'),
  ('a1650000-0000-0000-0000-0000000000a1', 'a1650000-0000-0000-0000-000000000002', 'b1', 'Reunião Vila Nova', now() + interval '1 day', now() + interval '1 day 1 hour', NULL),
  ('a1650000-0000-0000-0000-0000000000a1', 'a1650000-0000-0000-0000-000000000003', 'c1', 'Do Caio', now() + interval '1 day', now() + interval '1 day 1 hour', NULL),
  ('a1650000-0000-0000-0000-0000000000a2', 'a1650000-0000-0000-0000-000000000004', 'd1', 'Da Dora', now() + interval '1 day', now() + interval '1 day 1 hour', NULL);

-- Caio (ninguém) loga como Ana: vê Bia e... Ana é ela mesma, então só a Bia.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a1650000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"a1650000-0000-0000-0000-000000000001","role":"authenticated"}', true);

SELECT is((SELECT count(*)::int FROM public.listar_agendas_colegas()), 1, 'lista só colegas da empresa que compartilham (Bia)');

SELECT is(
  (SELECT titulo FROM public.eventos_agenda_colegas(
     ARRAY['a1650000-0000-0000-0000-000000000002']::uuid[], now(), now() + interval '7 days')),
  'Reunião Vila Nova', 'detalhes mostra o título');

SELECT is(
  (SELECT count(*)::int FROM public.eventos_agenda_colegas(
     ARRAY['a1650000-0000-0000-0000-000000000003', 'a1650000-0000-0000-0000-000000000004']::uuid[],
     now(), now() + interval '7 days')),
  0, '"ninguem" e outra empresa não devolvem nada');

SELECT is(
  (SELECT count(*)::int FROM public.eventos_agenda_colegas(
     ARRAY['a1650000-0000-0000-0000-000000000001']::uuid[], now(), now() + interval '7 days')),
  0, 'a própria agenda não sai por esta função');

SELECT throws_ok($$SELECT public.set_google_agenda_compartilhamento('todos')$$, '22023', NULL, 'modo inválido é recusado');
SELECT lives_ok($$SELECT public.set_google_agenda_compartilhamento('detalhes')$$, 'a pessoa muda o próprio modo');

-- Bia agora vê a Ana com título (Ana passou a "detalhes").
SELECT set_config('request.jwt.claim.sub', 'a1650000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"a1650000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SELECT is(
  (SELECT titulo FROM public.eventos_agenda_colegas(
     ARRAY['a1650000-0000-0000-0000-000000000001']::uuid[], now(), now() + interval '7 days')),
  'Consulta médica', 'depois de mudar para detalhes o colega vê o título');

-- Volta para "ocupado": título mascarado.
SELECT set_config('request.jwt.claim.sub', 'a1650000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"a1650000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SELECT public.set_google_agenda_compartilhamento('ocupado');
SELECT set_config('request.jwt.claim.sub', 'a1650000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"a1650000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SELECT is(
  (SELECT titulo FROM public.eventos_agenda_colegas(
     ARRAY['a1650000-0000-0000-0000-000000000001']::uuid[], now(), now() + interval '7 days')),
  'Ocupado', '"ocupado" mascara o título');

SELECT * FROM finish();
ROLLBACK;
