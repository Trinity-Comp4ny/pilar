-- pgTAP: SPEC 174 fase 2, etapas isoladas por empresa e um aviso quando a leitura da obra termina.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(4);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000017411', 'Empresa Leitura A', NULL, TRUE, '{"obras": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('17410000-0000-0000-0000-00000000000a', 'user-a-1741@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('17410000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000017411', 'A', 'L174', 'user-a-1741@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id;
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.obras (id, empresa_id, nome, created_by) VALUES
  ('17410000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000017411', 'Obra Leitura',
   '17410000-0000-0000-0000-00000000000a');
INSERT INTO public.obra_projeto_arquivo (empresa_id, obra_id, nome, caminho, tamanho_bytes, formato, criado_por)
SELECT '00000000-0000-0000-0000-000000017411', '17410000-0000-0000-0000-0000000000b1', n,
  '00000000-0000-0000-0000-000000017411/17410000-0000-0000-0000-0000000000b1/' || n, 1, 'dwg',
  '17410000-0000-0000-0000-00000000000a'
FROM unnest(ARRAY['a.dwg', 'b.dwg']) AS n;

UPDATE public.obra_projeto_arquivo SET status = 'pronto' WHERE nome = 'a.dwg';
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE tipo = 'projeto_lido'), 0, 'não avisa com arquivo na fila');
UPDATE public.obra_projeto_arquivo SET status = 'revisar' WHERE nome = 'b.dwg';
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE tipo = 'projeto_lido'), 1, 'avisa quem enviou ao terminar');

SELECT ok(NOT has_table_privilege('authenticated', 'public.obra_projeto_etapa', 'INSERT'), 'empresa não escreve etapa');

INSERT INTO public.obra_projeto_etapa (empresa_id, obra_id, texto) VALUES
  ('00000000-0000-0000-0000-000000017411', '17410000-0000-0000-0000-0000000000b1', 'Arquitetura lida');
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.obra_projeto_etapa), 0, 'sem empresa no token não vê etapa');

SELECT * FROM finish();
ROLLBACK;
