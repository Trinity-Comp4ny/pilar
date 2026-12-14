-- pgTAP: SPEC 174 fase 1, arquivos de projeto da obra isolados por empresa; o usuário não define o status.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(7);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000017401', 'Empresa Projeto A', NULL, TRUE, '{"obras": true}'::jsonb),
  ('00000000-0000-0000-0000-000000017402', 'Empresa Projeto B', NULL, TRUE, '{"obras": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('17400000-0000-0000-0000-00000000000a', 'user-a-174@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('17400000-0000-0000-0000-00000000000b', 'user-b-174@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('17400000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000017401', 'A', 'S174', 'user-a-174@test.com', 'admin', TRUE),
  ('17400000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000017402', 'B', 'S174', 'user-b-174@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, empresa_id = EXCLUDED.empresa_id;
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.obras (id, empresa_id, nome, created_by) VALUES
  ('17400000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000017401', 'Obra A 174',
   '17400000-0000-0000-0000-00000000000a');

CREATE OR REPLACE FUNCTION pg_temp.como(p_user uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

SELECT is((SELECT public FROM storage.buckets WHERE id = 'obra-projeto'), false, 'bucket privado');

SET LOCAL ROLE authenticated;
SELECT pg_temp.como('17400000-0000-0000-0000-00000000000a');

SELECT lives_ok($$
  INSERT INTO public.obra_projeto_arquivo (obra_id, nome, caminho, tamanho_bytes, formato) VALUES
    ('17400000-0000-0000-0000-0000000000b1', 'a.dwg',
     '00000000-0000-0000-0000-000000017401/17400000-0000-0000-0000-0000000000b1/a.dwg', 1, 'dwg')
$$, 'envia arquivo na própria obra');
SELECT is((SELECT status FROM public.obra_projeto_arquivo), 'na_fila', 'entra na fila');
SELECT throws_ok($$ UPDATE public.obra_projeto_arquivo SET status = 'pronto' $$, '42501', NULL, 'não muda o status');

SELECT pg_temp.como('17400000-0000-0000-0000-00000000000b');

SELECT is((SELECT count(*)::int FROM public.obra_projeto_arquivo), 0, 'outra empresa não vê');
SELECT throws_ok($$
  INSERT INTO public.obra_projeto_arquivo (obra_id, nome, caminho, tamanho_bytes, formato) VALUES
    ('17400000-0000-0000-0000-0000000000b1', 'b.dwg',
     '00000000-0000-0000-0000-000000017402/17400000-0000-0000-0000-0000000000b1/b.dwg', 1, 'dwg')
$$, '42501', NULL, 'outra empresa não envia na obra alheia');
DELETE FROM public.obra_projeto_arquivo;

RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.obra_projeto_arquivo WHERE empresa_id = '00000000-0000-0000-0000-000000017401'),
  1, 'outra empresa não remove');

SELECT * FROM finish();
ROLLBACK;
