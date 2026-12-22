-- pgTAP: projeto de exemplo não vira aviso, pendência nem número do resumo (SPEC 198, migration 20261271000000).
-- Compara três projetos iguais e atrasados: um de verdade, o exemplo intocado e o exemplo que alguém renomeou
-- (virou projeto de verdade, então avisa). A transação inteira é revertida.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(8);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features)
VALUES ('a1950000-0000-0000-0000-0000000000a1', 'Empresa exemplo', NULL, TRUE,
  '{"financeiro": true, "leads": true, "projetos": true, "obras": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at)
VALUES ('a1950000-0000-0000-0000-000000000001', 'admin@exemplo.test', '{}'::jsonb, 'authenticated', 'authenticated', now())
ON CONFLICT (id) DO NOTHING;
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed)
VALUES ('a1950000-0000-0000-0000-000000000001', 'a1950000-0000-0000-0000-0000000000a1', 'Ana', 'Admin',
  'admin@exemplo.test', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

DO $$ BEGIN
  PERFORM set_config('request.jwt.claims',
    '{"sub": "a1950000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
END $$;

INSERT INTO public.projetos (id, empresa_id, nome, status, data_previsao, exemplo)
VALUES
  ('a1950000-0000-0000-0000-00000000f001', 'a1950000-0000-0000-0000-0000000000a1', 'Edifício Aurora', 'Em andamento', CURRENT_DATE - 10, FALSE),
  ('a1950000-0000-0000-0000-00000000f002', 'a1950000-0000-0000-0000-0000000000a1', 'Projeto de exemplo', 'Em andamento', CURRENT_DATE - 10, TRUE),
  ('a1950000-0000-0000-0000-00000000f003', 'a1950000-0000-0000-0000-0000000000a1', 'Casa da Praia', 'Em andamento', CURRENT_DATE - 10, TRUE);

-- Disciplina atrasada nos dois primeiros: também tem aviso próprio.
INSERT INTO public.projeto_disciplinas (projeto_id, nome, status, data_fim)
VALUES
  ('a1950000-0000-0000-0000-00000000f001', 'Estrutural real', 'Em Andamento', CURRENT_DATE - 5),
  ('a1950000-0000-0000-0000-00000000f002', 'Estrutural exemplo', 'Em Andamento', CURRENT_DATE - 5);

-- ── Fila de pendências ──
SELECT ok(
  EXISTS (SELECT 1 FROM public.agente_pendencias_detectar('a1950000-0000-0000-0000-0000000000a1') d
          WHERE d.projeto_id = 'a1950000-0000-0000-0000-00000000f001'),
  'pendências: o projeto de verdade atrasado aparece');
SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.agente_pendencias_detectar('a1950000-0000-0000-0000-0000000000a1') d
              WHERE d.projeto_id = 'a1950000-0000-0000-0000-00000000f002'),
  'pendências: o exemplo não aparece');
SELECT ok(
  EXISTS (SELECT 1 FROM public.agente_pendencias_detectar('a1950000-0000-0000-0000-0000000000a1') d
          WHERE d.projeto_id = 'a1950000-0000-0000-0000-00000000f003'),
  'pendências: o exemplo renomeado aparece');

-- ── Sino e e-mail ──
SELECT public.gerar_notificacoes_ambient();
SELECT ok(
  EXISTS (SELECT 1 FROM public.notificacoes n WHERE n.link = '/projetos/a1950000-0000-0000-0000-00000000f001'),
  'notificações: o projeto de verdade atrasado avisa');
SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.notificacoes n WHERE n.link = '/projetos/a1950000-0000-0000-0000-00000000f002'),
  'notificações: o exemplo não avisa');

SELECT is(
  (SELECT array_agg(DISTINCT substring(n.titulo FROM 'Estrutural (real|exemplo)')) FROM public.notificacoes n
   WHERE n.empresa_id = 'a1950000-0000-0000-0000-0000000000a1' AND n.titulo LIKE '%Estrutural%'),
  ARRAY['real'], 'notificações: disciplina do exemplo também não avisa');

-- ── Resumo da semana ──
SELECT is(
  (public.get_resumo_semanal_fatos() #>> '{projetos,ativos}')::int, 2,
  'resumo: conta o de verdade e o renomeado, não o exemplo');
SELECT is(
  (public.get_resumo_semanal_fatos() #>> '{projetos,atrasados}')::int, 2,
  'resumo: o exemplo não entra nos atrasados');

SELECT * FROM finish();
ROLLBACK;
