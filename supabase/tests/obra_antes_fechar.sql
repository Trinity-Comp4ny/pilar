-- pgTAP: pedidos de foto antes de fechar (SPEC 195, migration 20261270000000).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(14);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-0000000f0aaa', 'Empresa Fechar A', NULL, TRUE, '{"obras": true}'::jsonb),
  ('00000000-0000-0000-0000-0000000f0bbb', 'Empresa Fechar B', NULL, TRUE, '{"obras": true}'::jsonb);
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('77777777-0000-0000-0000-0000000f0a01', 'fechar_a@test.com', '{}'::jsonb, 'authenticated', 'authenticated'),
  ('77777777-0000-0000-0000-0000000f0b01', 'fechar_b@test.com', '{}'::jsonb, 'authenticated', 'authenticated');
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('77777777-0000-0000-0000-0000000f0a01', '00000000-0000-0000-0000-0000000f0aaa', 'Fechar', 'A', 'fechar_a@test.com', 'admin', TRUE),
  ('77777777-0000-0000-0000-0000000f0b01', '00000000-0000-0000-0000-0000000f0bbb', 'Fechar', 'B', 'fechar_b@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, empresa_id = EXCLUDED.empresa_id;

CREATE FUNCTION pg_temp.entrar(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  PERFORM set_config('role', 'authenticated', true);
END; $$;

INSERT INTO public.obras (id, empresa_id, nome, status, created_by) VALUES
  ('00000000-0000-0000-0000-0000000f2aaa', '00000000-0000-0000-0000-0000000f0aaa', 'Obra A', 'planejada', '77777777-0000-0000-0000-0000000f0a01'),
  ('00000000-0000-0000-0000-0000000f2bbb', '00000000-0000-0000-0000-0000000f0bbb', 'Obra B', 'planejada', '77777777-0000-0000-0000-0000000f0b01');
SELECT set_config('pgtap.token', encode(extensions.gen_random_bytes(32), 'hex'), false);
INSERT INTO public.campo_accounts (id, empresa_id, obra_id, nome, email, senha_hash, must_change_senha, ativo, token_sessao, token_expira_em)
VALUES ('00000000-0000-0000-0000-0000000f3aaa', '00000000-0000-0000-0000-0000000f0aaa', '00000000-0000-0000-0000-0000000f2aaa',
  'Mestre', 'mestre.fechar@test.com', extensions.crypt('senhaqualquer12', extensions.gen_salt('bf')), false, true,
  encode(extensions.digest(current_setting('pgtap.token'), 'sha256'), 'hex'), now() + interval '30 days');
INSERT INTO public.obra_antes_fechar (id, empresa_id, obra_id, o_que) VALUES
  ('00000000-0000-0000-0000-0000000f4bbb', '00000000-0000-0000-0000-0000000f0bbb', '00000000-0000-0000-0000-0000000f2bbb', 'Da empresa B');

SELECT pg_temp.entrar('77777777-0000-0000-0000-0000000f0a01');
SELECT lives_ok($$ INSERT INTO public.obra_antes_fechar (id, empresa_id, obra_id, o_que, onde, fecha_em) VALUES
  ('00000000-0000-0000-0000-0000000f4aaa', '00000000-0000-0000-0000-0000000f0aaa', '00000000-0000-0000-0000-0000000f2aaa', 'Parede da pia', 'Cozinha', current_date + 1),
  ('00000000-0000-0000-0000-0000000f4aab', '00000000-0000-0000-0000-0000000f0aaa', '00000000-0000-0000-0000-0000000f2aaa', 'Forro', NULL, NULL) $$,
  'o escritório pede foto na própria obra');
SELECT throws_ok($$ INSERT INTO public.obra_antes_fechar (empresa_id, obra_id, o_que) VALUES
  ('00000000-0000-0000-0000-0000000f0aaa', '00000000-0000-0000-0000-0000000f2bbb', 'x') $$, '42501', NULL,
  'não pede foto em obra de outra empresa');
SELECT is((SELECT count(*)::int FROM public.obra_antes_fechar), 2, 'só enxerga os pedidos da própria empresa');
SELECT throws_ok($$ INSERT INTO public.obra_antes_fechar (empresa_id, obra_id, o_que, fotos_minimas) VALUES
  ('00000000-0000-0000-0000-0000000f0aaa', '00000000-0000-0000-0000-0000000f2aaa', 'x', 0) $$, '23514', NULL,
  'pedido sem nenhuma foto não existe');
RESET ROLE;

CREATE TEMP TABLE r (k text PRIMARY KEY, v json);
INSERT INTO r SELECT 'certo', public._campo_criar_registro(current_setting('pgtap.token'), gen_random_uuid(), current_date,
  NULL, NULL, NULL, ARRAY['e/o/1.jpg', 'e/o/2.jpg'], '00000000-0000-0000-0000-0000000f4aaa');
INSERT INTO r SELECT 'alheio', public._campo_criar_registro(current_setting('pgtap.token'), gen_random_uuid(), current_date,
  NULL, NULL, NULL, ARRAY['e/o/3.jpg'], '00000000-0000-0000-0000-0000000f4bbb');
INSERT INTO r SELECT 'antigo', public._campo_criar_registro(p_token => current_setting('pgtap.token'), p_client_id => gen_random_uuid(),
  p_data => current_date, p_texto => 'sem pedido', p_audio_path => NULL, p_audio_duracao_s => NULL, p_fotos => '{}');

SELECT is((SELECT antes_fechar_id FROM public.obra_registro WHERE id = (SELECT (v->>'registro_id')::uuid FROM r WHERE k = 'certo')),
  '00000000-0000-0000-0000-0000000f4aaa'::uuid, 'a foto entra no pedido');
SELECT is((SELECT v->>'ok' FROM r WHERE k = 'alheio'), 'true', 'pedido de outra obra não prende a fila');
SELECT is((SELECT antes_fechar_id FROM public.obra_registro WHERE id = (SELECT (v->>'registro_id')::uuid FROM r WHERE k = 'alheio')),
  NULL, 'e a foto entra sem vínculo');
SELECT is((SELECT v->>'ok' FROM r WHERE k = 'antigo'), 'true', 'a chamada antiga, sem o pedido, continua valendo');

SET LOCAL ROLE anon;
SELECT is(public.campo_listar_antes_fechar('token-errado')->>'ok', 'false', 'token inválido não lista');
SELECT is(json_array_length(public.campo_listar_antes_fechar(current_setting('pgtap.token'))->'pedidos'), 2, 'o mestre vê os pedidos da obra dele');
SELECT is((public.campo_listar_antes_fechar(current_setting('pgtap.token'))->'pedidos'->0->>'fotos')::int, 2,
  'com as fotos já recebidas, o que tem data em cima');
RESET ROLE;

UPDATE public.obra_antes_fechar SET fechado_em = now() WHERE id = '00000000-0000-0000-0000-0000000f4aab';
SELECT is(json_array_length(public.campo_listar_antes_fechar(current_setting('pgtap.token'))->'pedidos'), 1, 'fechado sai do celular');
DELETE FROM public.obra_antes_fechar WHERE id = '00000000-0000-0000-0000-0000000f4aaa';
SELECT is((SELECT cardinality(fotos) FROM public.obra_registro WHERE id = (SELECT (v->>'registro_id')::uuid FROM r WHERE k = 'certo')),
  2, 'apagar o pedido não apaga a foto');
SELECT is((SELECT antes_fechar_id FROM public.obra_registro WHERE id = (SELECT (v->>'registro_id')::uuid FROM r WHERE k = 'certo')),
  NULL, 'só desfaz o vínculo');

SELECT * FROM finish();
ROLLBACK;
