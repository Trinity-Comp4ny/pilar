-- pgTAP: SPEC 174, limite de leituras por obra no mês.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(4);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000017421', 'Empresa Leitura A', NULL, TRUE, '{"obras": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('17420000-0000-0000-0000-00000000000a', 'user-a-1742@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('17420000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000017421', 'A', 'C174', 'user-a-1742@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id;
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.obras (id, empresa_id, nome, created_by) VALUES
  ('17420000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000017421', 'Obra Leitura',
   '17420000-0000-0000-0000-00000000000a');
SELECT is(public.obra_projeto_bloqueio('17420000-0000-0000-0000-0000000000b1'), NULL, 'obra sem uso pode ler');

INSERT INTO public.obra_projeto_uso (empresa_id, obra_id, created_at)
SELECT '00000000-0000-0000-0000-000000017421', '17420000-0000-0000-0000-0000000000b1', now() - interval '40 days'
FROM generate_series(1, 5);
SELECT is(public.obra_projeto_bloqueio('17420000-0000-0000-0000-0000000000b1'), NULL, 'mês passado não conta');

INSERT INTO public.obra_projeto_uso (empresa_id, obra_id)
SELECT '00000000-0000-0000-0000-000000017421', '17420000-0000-0000-0000-0000000000b1' FROM generate_series(1, 5);
SELECT is(public.obra_projeto_bloqueio('17420000-0000-0000-0000-0000000000b1'),
  'Esta obra já usou as 5 leituras do mês.', 'sexta leitura da obra é barrada');

SELECT ok(NOT has_table_privilege('authenticated', 'public.obra_projeto_uso', 'DELETE'), 'empresa não apaga o próprio uso');

SELECT * FROM finish();
ROLLBACK;
