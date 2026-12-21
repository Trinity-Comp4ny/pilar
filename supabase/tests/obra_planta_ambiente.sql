-- pgTAP: SPEC 174, nome dado a um ambiente da planta isolado por empresa; só o nome é editável.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(7);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000017411', 'Empresa Planta A', NULL, TRUE, '{"obras": true}'::jsonb),
  ('00000000-0000-0000-0000-000000017412', 'Empresa Planta B', NULL, TRUE, '{"obras": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('17410000-0000-0000-0000-00000000000a', 'user-a-planta@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('17410000-0000-0000-0000-00000000000b', 'user-b-planta@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('17410000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000017411', 'A', 'Planta', 'user-a-planta@test.com', 'admin', TRUE),
  ('17410000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000017412', 'B', 'Planta', 'user-b-planta@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, empresa_id = EXCLUDED.empresa_id;
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.obras (id, empresa_id, nome, created_by) VALUES
  ('17410000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000017411', 'Obra A Planta',
   '17410000-0000-0000-0000-00000000000a');

CREATE OR REPLACE FUNCTION pg_temp.como(p_user uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.como('17410000-0000-0000-0000-00000000000a');

SELECT lives_ok($$
  INSERT INTO public.obra_planta_ambiente (obra_id, pavimento, nome_lido, x, y, nome) VALUES
    ('17410000-0000-0000-0000-0000000000b1', 'térreo', 'Sala', 1, 2, 'Sala de estar')
$$, 'nomeia ambiente na própria obra');
SELECT lives_ok($$ UPDATE public.obra_planta_ambiente SET nome = 'Living' $$, 'renomeia');
SELECT throws_ok($$ UPDATE public.obra_planta_ambiente SET nome_lido = 'Outro' $$, '42501', NULL, 'não muda o nome lido');

SELECT pg_temp.como('17410000-0000-0000-0000-00000000000b');

SELECT is((SELECT count(*)::int FROM public.obra_planta_ambiente), 0, 'outra empresa não vê');
SELECT throws_ok($$
  INSERT INTO public.obra_planta_ambiente (obra_id, pavimento, nome_lido, x, y, nome) VALUES
    ('17410000-0000-0000-0000-0000000000b1', 'térreo', 'Sala', 1, 2, 'Invasão')
$$, '42501', NULL, 'outra empresa não nomeia na obra alheia');
UPDATE public.obra_planta_ambiente SET nome = 'Invasão';
DELETE FROM public.obra_planta_ambiente;

RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.obra_planta_ambiente WHERE obra_id = '17410000-0000-0000-0000-0000000000b1'),
  1, 'outra empresa não remove');
SELECT is((SELECT nome FROM public.obra_planta_ambiente WHERE obra_id = '17410000-0000-0000-0000-0000000000b1'),
  'Living', 'outra empresa não renomeia');

SELECT * FROM finish();
ROLLBACK;
