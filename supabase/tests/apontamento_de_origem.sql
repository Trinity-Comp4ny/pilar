-- pgTAP: apontamento a partir do portal e da obra (SPEC 192; migration 20261268000000).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(11);
CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas (id, nome, onboarding_completed, features) VALUES
  ('a1920000-0000-0000-0000-0000000000a1', 'Empresa A 192', true, '{"obras": true}'),
  ('a1920000-0000-0000-0000-0000000000b1', 'Empresa B 192', true, '{"obras": true}');
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1920000-0000-0000-0000-000000000001', 'adm@a192.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1920000-0000-0000-0000-000000000003', 'adm@b192.test', '{}', 'authenticated', 'authenticated', now());
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1920000-0000-0000-0000-000000000001', 'a1920000-0000-0000-0000-0000000000a1', 'Ana', 'R', 'adm@a192.test', 'admin', true),
  ('a1920000-0000-0000-0000-000000000003', 'a1920000-0000-0000-0000-0000000000b1', 'Bia', 'S', 'adm@b192.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.projetos (id, empresa_id, nome, status) VALUES
  ('a1920000-0000-0000-0000-0000000000c1', 'a1920000-0000-0000-0000-0000000000a1', 'Edifício', 'Planejamento'),
  ('a1920000-0000-0000-0000-0000000000c2', 'a1920000-0000-0000-0000-0000000000a1', 'Outro', 'Planejamento');
INSERT INTO public.projeto_disciplinas (id, projeto_id, nome, status) VALUES
  ('a1920000-0000-0000-0000-0000000000d1', 'a1920000-0000-0000-0000-0000000000c1', 'Hidráulico', 'Em Andamento'),
  ('a1920000-0000-0000-0000-0000000000d2', 'a1920000-0000-0000-0000-0000000000c2', 'Elétrico', 'Em Andamento');
INSERT INTO public.obras (id, empresa_id, nome, projeto_id, created_by) VALUES
  ('a1920000-0000-0000-0000-0000000000e1', 'a1920000-0000-0000-0000-0000000000a1', 'Obra', 'a1920000-0000-0000-0000-0000000000c1', 'a1920000-0000-0000-0000-000000000001');
INSERT INTO public.portal_mensagens (id, empresa_id, projeto_id, obra_id, autor_tipo, autor_nome, texto) VALUES
  ('a1920000-0000-0000-0000-000000000011', 'a1920000-0000-0000-0000-0000000000a1', 'a1920000-0000-0000-0000-0000000000c1', NULL, 'cliente', 'Helena', 'Dá para mudar a pia?'),
  ('a1920000-0000-0000-0000-000000000012', 'a1920000-0000-0000-0000-0000000000a1', NULL, 'a1920000-0000-0000-0000-0000000000e1', 'cliente', 'Helena', 'E o ralo?'),
  ('a1920000-0000-0000-0000-000000000013', 'a1920000-0000-0000-0000-0000000000a1', 'a1920000-0000-0000-0000-0000000000c1', NULL, 'escritorio', 'Ana', 'Vamos ver');
INSERT INTO public.obra_registro (id, empresa_id, obra_id, client_id, autor_nome, data_registro, tipo, texto_bruto) VALUES
  ('a1920000-0000-0000-0000-000000000021', 'a1920000-0000-0000-0000-0000000000a1', 'a1920000-0000-0000-0000-0000000000e1', gen_random_uuid(), 'Carlos', '2026-12-01', 'texto', 'Tubo cruza a viga');
SET LOCAL session_replication_role = 'origin';

SELECT ok(NOT has_function_privilege('anon', 'public.apontamento_de_origem(uuid, jsonb, uuid, uuid)', 'EXECUTE'), 'anon não executa');
SELECT pg_temp.como('a1920000-0000-0000-0000-000000000001');
SELECT set_config('role', 'authenticated', true);
CREATE TEMP TABLE d AS SELECT '{"titulo":"Pia","categoria":"pedido_cliente","disciplinas":["a1920000-0000-0000-0000-0000000000d1"]}'::jsonb AS j;

SELECT lives_ok($$ SELECT public.apontamento_de_origem('a1920000-0000-0000-0000-0000000000c1', (SELECT j FROM d), 'a1920000-0000-0000-0000-000000000011') $$, 'pedido do projeto vira apontamento');
SELECT is((SELECT e.detalhe || '|' || COALESCE(e.comentario, '') FROM public.apontamento_eventos e JOIN public.apontamentos a ON a.id = e.apontamento_id
  WHERE a.mensagem_id = 'a1920000-0000-0000-0000-000000000011'), 'pedido do cliente no portal|', 'histórico diz a origem sem copiar a mensagem');
SELECT throws_like($$ SELECT public.apontamento_de_origem('a1920000-0000-0000-0000-0000000000c1', (SELECT j FROM d), 'a1920000-0000-0000-0000-000000000011') $$, '%AP-001%', 'o mesmo pedido não vira dois');
SELECT lives_ok($$ SELECT public.apontamento_de_origem('a1920000-0000-0000-0000-0000000000c1', (SELECT j FROM d), 'a1920000-0000-0000-0000-000000000012') $$, 'pedido da obra cai no projeto dela');
SELECT lives_ok($$ SELECT public.apontamento_de_origem('a1920000-0000-0000-0000-0000000000c1', (SELECT j FROM d), NULL, 'a1920000-0000-0000-0000-000000000021') $$, 'registro da obra vira apontamento');
SELECT is((SELECT count(*)::int FROM public.apontamentos), 3, 'a repetição recusada não deixou resto');
SELECT throws_ok($$ SELECT public.apontamento_de_origem('a1920000-0000-0000-0000-0000000000c1', (SELECT j FROM d), 'a1920000-0000-0000-0000-000000000013') $$, '42501', NULL, 'mensagem do escritório não é pedido');
SELECT throws_ok($$ SELECT public.apontamento_de_origem('a1920000-0000-0000-0000-0000000000c2', '{"titulo":"X","disciplinas":["a1920000-0000-0000-0000-0000000000d2"]}', NULL, 'a1920000-0000-0000-0000-000000000021') $$, '42501', NULL, 'registro de outro projeto é recusado');
SELECT throws_ok($$ SELECT public.apontamento_de_origem('a1920000-0000-0000-0000-0000000000c1', (SELECT j FROM d)) $$, '22023', NULL, 'sem origem é recusado');
SELECT pg_temp.como('a1920000-0000-0000-0000-000000000003');
SELECT throws_ok($$ SELECT public.apontamento_de_origem('a1920000-0000-0000-0000-0000000000c1', (SELECT j FROM d), NULL, 'a1920000-0000-0000-0000-000000000021') $$, '42501', NULL, 'outra empresa não cria');
SELECT * FROM finish();
ROLLBACK;
