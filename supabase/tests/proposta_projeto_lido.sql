-- pgTAP: ambientes lidos do projeto do cliente (SPEC 210).
-- Cobre: gravar e regravar; quem e quando vêm do servidor; isolamento entre empresas; conta em leitura não grava;
-- anônimo não lê; e gravar os ambientes não invalida o link já enviado ao cliente.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(13);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a2100000-0000-0000-0000-0000000000a1', 'Empresa A 210', NULL, true, '{"propostas": true}'),
  ('a2100000-0000-0000-0000-0000000000b1', 'Empresa B 210', NULL, true, '{"propostas": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a2100000-0000-0000-0000-000000000001', 'admin@a210.test', '{}', 'authenticated', 'authenticated', now()),
  ('a2100000-0000-0000-0000-000000000003', 'admin@b210.test', '{}', 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a2100000-0000-0000-0000-000000000001', 'a2100000-0000-0000-0000-0000000000a1', 'Dev', 'Local', 'admin@a210.test', 'admin', true),
  ('a2100000-0000-0000-0000-000000000003', 'a2100000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b210.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

SELECT pg_temp.como('a2100000-0000-0000-0000-000000000001');
INSERT INTO public.propostas (id, empresa_id, titulo, status) VALUES
  ('a2100000-0000-0000-0000-0000000000f1', 'a2100000-0000-0000-0000-0000000000a1', 'Residência Lago', 'rascunho');
CREATE TEMP TABLE antes AS SELECT public.proposta_link_digest('a2100000-0000-0000-0000-0000000000f1') AS d;

SELECT set_config('role', 'authenticated', true);
SELECT lives_ok($$INSERT INTO public.proposta_projeto_lido (proposta_id, ambientes, lido_por)
  VALUES ('a2100000-0000-0000-0000-0000000000f1', '[{"nome":"Sala","area":24.6}]', 'a2100000-0000-0000-0000-000000000003')$$,
  'quem edita propostas grava os ambientes');
SELECT is((SELECT empresa_id FROM public.proposta_projeto_lido), 'a2100000-0000-0000-0000-0000000000a1'::uuid,
  'a empresa vem da pessoa');
SELECT is((SELECT lido_por FROM public.proposta_projeto_lido), 'a2100000-0000-0000-0000-000000000001'::uuid,
  'quem leu vem do servidor, não do navegador');
SELECT lives_ok($$INSERT INTO public.proposta_projeto_lido (proposta_id, ambientes)
  VALUES ('a2100000-0000-0000-0000-0000000000f1', '[{"nome":"Sala","area":25},{"nome":"Copa","area":9}]')
  ON CONFLICT (proposta_id) DO UPDATE SET ambientes = EXCLUDED.ambientes$$, 'conferir de novo regrava a lista');
SELECT is((SELECT jsonb_array_length(ambientes) FROM public.proposta_projeto_lido), 2, 'e fica uma lista só');
SELECT throws_ok($$UPDATE public.proposta_projeto_lido SET ambientes = '{"nome":"Sala"}'$$, '23514', NULL,
  'o que não é lista é recusado');

-- Conta em modo leitura vê e não grava.
SELECT set_config('role', 'postgres', true);
UPDATE public.empresas SET leitura_desde = now() WHERE id = 'a2100000-0000-0000-0000-0000000000a1';
SELECT set_config('role', 'authenticated', true);
SELECT throws_ok($$UPDATE public.proposta_projeto_lido SET ambientes = '[]'$$, 'P0001', 'empresa_em_leitura',
  'empresa em leitura não grava');
SELECT set_config('role', 'postgres', true);
UPDATE public.empresas SET leitura_desde = NULL WHERE id = 'a2100000-0000-0000-0000-0000000000a1';
SELECT set_config('role', 'authenticated', true);

SELECT pg_temp.como('a2100000-0000-0000-0000-000000000003');
SELECT is((SELECT count(*)::int FROM public.proposta_projeto_lido), 0, 'outra empresa não vê');
SELECT throws_ok($$INSERT INTO public.proposta_projeto_lido (proposta_id, ambientes)
  VALUES ('a2100000-0000-0000-0000-0000000000f1', '[]')$$, '42501', NULL, 'outra empresa não grava na proposta alheia');
UPDATE public.proposta_projeto_lido SET ambientes = '[]';

SELECT set_config('role', 'anon', true);
SELECT throws_ok('SELECT 1 FROM public.proposta_projeto_lido', '42501', NULL, 'anônimo não lê');

SELECT set_config('role', 'postgres', true);
SELECT is((SELECT jsonb_array_length(ambientes) FROM public.proposta_projeto_lido
  WHERE proposta_id = 'a2100000-0000-0000-0000-0000000000f1'), 2, 'a tentativa da outra empresa não mudou nada');
SELECT is(public.proposta_link_digest('a2100000-0000-0000-0000-0000000000f1'), (SELECT d FROM antes),
  'o link enviado ao cliente continua valendo');
UPDATE public.propostas SET deleted_at = now() WHERE id = 'a2100000-0000-0000-0000-0000000000f1';
SELECT pg_temp.como('a2100000-0000-0000-0000-000000000001');
SELECT set_config('role', 'authenticated', true);
SELECT throws_ok($$UPDATE public.proposta_projeto_lido SET ambientes = '[]'$$, '42501', NULL,
  'proposta excluída não recebe ambientes');

SELECT * FROM finish();
ROLLBACK;
