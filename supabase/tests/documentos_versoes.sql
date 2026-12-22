-- SPEC 188: versão imutável, uma liberada por documento, só a coordenação libera e o cliente vê só a liberada.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(22);

INSERT INTO public.empresas (id, nome, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000188001', 'Empresa A', true, '{"projetos": true, "portal_cliente": true}'),
  ('00000000-0000-0000-0000-000000188002', 'Empresa B', true, '{"projetos": true, "portal_cliente": true}')
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('dddddddd-0000-0000-0000-000000188001', 'a188@test.com', '{}', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000188002', 'b188@test.com', '{}', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000188003', 'c188@test.com', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('dddddddd-0000-0000-0000-000000188001', '00000000-0000-0000-0000-000000188001', 'Ana', 'Ribeiro', 'a188@test.com', 'admin', true),
  ('dddddddd-0000-0000-0000-000000188002', '00000000-0000-0000-0000-000000188002', 'Bia', 'Souza', 'b188@test.com', 'admin', true),
  ('dddddddd-0000-0000-0000-000000188003', '00000000-0000-0000-0000-000000188001', 'Caio', 'Lima', 'c188@test.com', 'user', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role,
  first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name;
INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('eeeeeeee-0000-0000-0000-000000188001', '00000000-0000-0000-0000-000000188001', 'Dono'),
  ('eeeeeeee-0000-0000-0000-000000188002', '00000000-0000-0000-0000-000000188001', 'Outro');
INSERT INTO public.projetos (id, empresa_id, nome, status, cliente_id, data_inicio) VALUES
  ('bbbbbbbb-0000-0000-0000-000000188001', '00000000-0000-0000-0000-000000188001', 'Projeto', 'Em andamento',
   'eeeeeeee-0000-0000-0000-000000188001', current_date);
INSERT INTO public.cliente_portal_accounts (cliente_id, empresa_id, nome, email, senha_hash, ativo, token_sessao, token_expira_em)
VALUES
  ('eeeeeeee-0000-0000-0000-000000188001', '00000000-0000-0000-0000-000000188001', 'Dono', 'dono188@test.com', 'x', true,
   encode(digest('t188-dono', 'sha256'), 'hex'), now() + interval '1 day'),
  ('eeeeeeee-0000-0000-0000-000000188002', '00000000-0000-0000-0000-000000188001', 'Outro', 'outro188@test.com', 'x', true,
   encode(digest('t188-outro', 'sha256'), 'hex'), now() + interval '1 day');

INSERT INTO public.projeto_disciplinas (id, projeto_id, nome) VALUES
  ('ffffffff-0000-0000-0000-000000188001', 'bbbbbbbb-0000-0000-0000-000000188001', 'Estrutural');

CREATE FUNCTION pg_temp.como(p text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-0000-0000-0000-00000018800' || p, 'role', 'authenticated')::text, true);
$$;
CREATE FUNCTION pg_temp.no_portal(p_token text) RETURNS text LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(codigo || ' ' || revisao, ','), '') FROM public.portal_listar_documentos(p_token, 'bbbbbbbb-0000-0000-0000-000000188001');
$$;
CREATE FUNCTION pg_temp.v(p_rev text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.documento_versoes WHERE revisao = p_rev;
$$;

SELECT pg_temp.como('3');
SET LOCAL role authenticated;
CREATE TEMP TABLE doc AS SELECT public.documento_salvar('bbbbbbbb-0000-0000-0000-000000188001', 'EST-05', 'Pilares do térreo') AS id;
SELECT throws_ok($$ SELECT public.documento_salvar('bbbbbbbb-0000-0000-0000-000000188001', 'est-05', 'Outro') $$, 'P0001', NULL, 'código repetido é recusado');
SELECT throws_ok($$ SELECT public.documento_versao_adicionar((SELECT id FROM doc), 'R00', 'javascript:alert(1)') $$, 'P0001', NULL, 'só endereço https');
SELECT public.documento_versao_adicionar((SELECT id FROM doc), 'R00', 'https://drive.google.com/a');
SELECT throws_ok($$ SELECT public.documento_versao_adicionar((SELECT id FROM doc), 'r00', 'https://drive.google.com/b') $$, 'P0001', NULL, 'revisão não se repete');
SELECT throws_ok($$ UPDATE public.documento_versoes SET url = 'https://x.y' $$, '42501', NULL, 'versão não se edita');
SELECT throws_ok($$ SELECT public.documento_versao_mover(pg_temp.v('R00'), 'liberar') $$, '42501', NULL, 'quem não coordena não libera');
SELECT throws_ok($$ SELECT public.documento_versao_mover(pg_temp.v('R00'), 'enviar') $$, 'P0001', NULL, 'sem disciplina não entra em revisão');
SELECT public.documento_salvar('bbbbbbbb-0000-0000-0000-000000188001', 'EST-05', 'Pilares do térreo',
  'ffffffff-0000-0000-0000-000000188001', (SELECT id FROM doc));
SELECT lives_ok($$ SELECT public.documento_versao_mover(pg_temp.v('R00'), 'enviar') $$, 'quem edita manda para revisão');
SELECT throws_ok($$ SELECT public.documento_mostrar_cliente((SELECT id FROM doc), true) $$, '42501', NULL, 'quem não coordena não publica');

SELECT pg_temp.como('1');
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE tipo = 'documento_enviar'), 1, 'coordenação foi avisada');
SELECT public.documento_mostrar_cliente((SELECT id FROM doc), true);
SELECT is(pg_temp.no_portal('t188-dono'), '', 'em revisão não aparece no portal');
SELECT throws_ok($$ SELECT public.documento_versao_mover(pg_temp.v('R00'), 'reprovar') $$, 'P0001', NULL, 'reprovar pede motivo');
SELECT lives_ok($$ SELECT public.documento_versao_mover(pg_temp.v('R00'), 'liberar') $$, 'coordenação libera');
SELECT is((SELECT decidida_por_nome FROM public.documento_versoes), 'Ana Ribeiro', 'registra quem liberou');
SELECT throws_ok($$ SELECT public.documento_versao_mover(pg_temp.v('R00'), 'liberar') $$, 'P0001', NULL, 'não libera duas vezes');
SELECT public.documento_versao_adicionar((SELECT id FROM doc), 'R01', 'https://drive.google.com/b');
SELECT public.documento_versao_mover(pg_temp.v('R01'), 'enviar');

SET LOCAL role anon;
SELECT is(pg_temp.no_portal('t188-dono'), 'EST-05 R00', 'a liberada continua valendo enquanto a nova é revisada');
SELECT is(pg_temp.no_portal('t188-outro'), '', 'outro cliente não vê');
SELECT throws_ok($$ SELECT * FROM public.portal_listar_documentos('invalido', 'bbbbbbbb-0000-0000-0000-000000188001') $$, 'P0001', NULL, 'token inválido é recusado');

SET LOCAL role authenticated;
SELECT public.documento_versao_mover(pg_temp.v('R01'), 'liberar');
SELECT is((SELECT string_agg(revisao || ':' || situacao, ',' ORDER BY revisao) FROM public.documento_versoes), 'R00:substituida,R01:liberada', 'liberar substitui a anterior');
SELECT is(pg_temp.no_portal('t188-dono'), 'EST-05 R01', 'o cliente passa a ver a nova');
SELECT public.documento_mostrar_cliente((SELECT id FROM doc), false);
SELECT is(pg_temp.no_portal('t188-dono'), '', 'desmarcado sai do portal');

SELECT pg_temp.como('2');
SELECT is((SELECT count(*)::int FROM public.documentos) + (SELECT count(*)::int FROM public.documento_versoes), 0, 'outra empresa não vê');
SELECT throws_ok($$ SELECT public.documento_excluir((SELECT id FROM doc)) $$, '42501', NULL, 'outra empresa não apaga');
SELECT * FROM finish();
ROLLBACK;
