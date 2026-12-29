-- pgTAP: SPEC 221, passaporte da obra: foto só do registro da própria obra, uma capa, isolamento por empresa.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(17);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000022111', 'Empresa Passaporte A', NULL, TRUE, '{"obras": true}'::jsonb),
  ('00000000-0000-0000-0000-000000022112', 'Empresa Passaporte B', NULL, TRUE, '{"obras": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('22110000-0000-0000-0000-00000000000a', 'user-a-passaporte@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('22110000-0000-0000-0000-00000000000b', 'user-b-passaporte@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('22110000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000022111', 'A', 'Pass', 'user-a-passaporte@test.com', 'admin', TRUE),
  ('22110000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000022112', 'B', 'Pass', 'user-b-passaporte@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, empresa_id = EXCLUDED.empresa_id;
INSERT INTO public.obras (id, empresa_id, nome, created_by) VALUES
  ('22110000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000022111', 'Obra A1', '22110000-0000-0000-0000-00000000000a'),
  ('22110000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000022111', 'Obra A2', '22110000-0000-0000-0000-00000000000a');
INSERT INTO public.obra_registro (id, empresa_id, obra_id, autor_nome, data_registro, tipo, fotos, status, client_id) VALUES
  ('22110000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000022111', '22110000-0000-0000-0000-0000000000b1',
   'Carlos', '2026-12-01', 'foto', ARRAY['a/1.jpg', 'a/2.jpg'], 'pronto', gen_random_uuid()),
  ('22110000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000022111', '22110000-0000-0000-0000-0000000000b2',
   'Carlos', '2026-12-01', 'foto', ARRAY['b/1.jpg'], 'pronto', gen_random_uuid());
SET LOCAL session_replication_role = 'origin';

CREATE OR REPLACE FUNCTION pg_temp.como(p_user uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
CREATE OR REPLACE FUNCTION pg_temp.foto(p_registro text, p_path text, p_ambiente uuid) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.obra_passaporte_foto (obra_id, ambiente_id, registro_id, path)
  VALUES ('22110000-0000-0000-0000-0000000000b1', p_ambiente, ('22110000-0000-0000-0000-0000000000' || p_registro)::uuid, p_path);
$$;
CREATE OR REPLACE FUNCTION pg_temp.ambiente(p_nome text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.obra_passaporte_ambiente WHERE nome = p_nome;
$$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.como('22110000-0000-0000-0000-00000000000a');

SELECT lives_ok($$ INSERT INTO public.obra_passaporte_ambiente (obra_id, nome, pavimento) VALUES
  ('22110000-0000-0000-0000-0000000000b1', 'Cozinha', 'Térreo'),
  ('22110000-0000-0000-0000-0000000000b2', 'Sala', NULL) $$, 'cria ambientes');
SELECT lives_ok($$ INSERT INTO public.obra_passaporte_item (obra_id, ambiente_id, tipo, titulo) VALUES
  ('22110000-0000-0000-0000-0000000000b1', pg_temp.ambiente('Cozinha'), 'material', 'Porcelanato'),
  ('22110000-0000-0000-0000-0000000000b1', NULL, 'garantia', 'Telhado') $$, 'item do ambiente e da obra toda');
SELECT throws_ok($$ INSERT INTO public.obra_passaporte_item (obra_id, ambiente_id, tipo, titulo) VALUES
  ('22110000-0000-0000-0000-0000000000b1', pg_temp.ambiente('Sala'), 'material', 'Piso') $$, '23503', NULL,
  'ambiente de outra obra é recusado');
SELECT throws_ok($$ INSERT INTO public.obra_passaporte_item (obra_id, tipo, titulo) VALUES
  ('22110000-0000-0000-0000-0000000000b1', 'preco', 'X') $$, '23514', NULL, 'tipo fora da lista é recusado');

SELECT lives_ok($$ SELECT pg_temp.foto('c1', 'a/1.jpg', pg_temp.ambiente('Cozinha')) $$, 'foto do registro entra no ambiente');
SELECT throws_ok($$ SELECT pg_temp.foto('c1', 'a/1.jpg', pg_temp.ambiente('Cozinha')) $$, '23505', NULL, 'a mesma foto não entra duas vezes');
SELECT throws_ok($$ SELECT pg_temp.foto('c1', 'outro/arquivo.jpg', pg_temp.ambiente('Cozinha')) $$, '23514', NULL,
  'arquivo que não é do registro é recusado');
SELECT throws_ok($$ SELECT pg_temp.foto('c2', 'b/1.jpg', pg_temp.ambiente('Cozinha')) $$, '23514', NULL,
  'registro de outra obra é recusado');
SELECT lives_ok($$ SELECT pg_temp.foto('c1', 'a/1.jpg', NULL) $$, 'a mesma foto pode ser a capa');
SELECT throws_ok($$ SELECT pg_temp.foto('c1', 'a/2.jpg', NULL) $$, '23505', NULL, 'uma capa por obra');
SELECT throws_ok($$ UPDATE public.obra_passaporte_item SET obra_id = '22110000-0000-0000-0000-0000000000b2' $$, '42501', NULL,
  'o item não muda de obra');

SELECT pg_temp.como('22110000-0000-0000-0000-00000000000b');

SELECT is((SELECT count(*)::int FROM public.obra_passaporte_ambiente) + (SELECT count(*)::int FROM public.obra_passaporte_item)
  + (SELECT count(*)::int FROM public.obra_passaporte_foto), 0, 'outra empresa não vê nada');
SELECT throws_ok($$ INSERT INTO public.obra_passaporte_ambiente (obra_id, nome) VALUES
  ('22110000-0000-0000-0000-0000000000b1', 'Invasor') $$, '42501', NULL, 'outra empresa não cria na obra alheia');
DELETE FROM public.obra_passaporte_ambiente;

RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.obra_passaporte_ambiente WHERE nome IN ('Cozinha', 'Sala')), 2, 'outra empresa não apaga');

SET LOCAL ROLE anon;
SELECT throws_ok($$ SELECT count(*) FROM public.obra_passaporte_foto $$, '42501', NULL, 'visitante não lê');
RESET ROLE;

DELETE FROM public.obra_passaporte_ambiente WHERE nome = 'Cozinha';
SELECT is((SELECT string_agg(titulo, ',') FROM public.obra_passaporte_item), 'Telhado', 'apagar o ambiente leva os itens dele');
DELETE FROM public.obra_registro WHERE id = '22110000-0000-0000-0000-0000000000c1';
SELECT is((SELECT count(*)::int FROM public.obra_passaporte_foto), 0, 'apagar o registro tira a foto do passaporte');

SELECT * FROM finish();
ROLLBACK;
