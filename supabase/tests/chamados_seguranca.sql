-- pgTAP: segurança dos chamados, complemento de chamados_conversas.sql. A e B na mesma
-- empresa, C em outra, um ultra admin com MFA. Tudo que testa acesso roda como
-- authenticated: superuser ignora RLS.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(35);

CREATE OR REPLACE FUNCTION test_set_auth(p_user_id UUID, p_aal TEXT DEFAULT 'aal2')
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_user_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
  PERFORM set_config('role', 'authenticated', true);
END; $$;

CREATE OR REPLACE FUNCTION test_set_postgres()
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('role', 'postgres', true);
END; $$;

SELECT test_set_postgres();

INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at)
VALUES
  ('f2390000-0000-4000-8000-00000000000a', 'seg_a@empresareal.com.br', jsonb_build_object('company_name', 'Seguranca Um'), 'authenticated', 'authenticated', now()),
  ('f2390000-0000-4000-8000-00000000000b', 'seg_b@empresareal.com.br', jsonb_build_object('company_name', 'Seguranca B'), 'authenticated', 'authenticated', now()),
  ('f2390000-0000-4000-8000-00000000000c', 'seg_c@empresareal.com.br', jsonb_build_object('company_name', 'Seguranca Dois'), 'authenticated', 'authenticated', now()),
  ('f2390000-0000-4000-8000-00000000000d', 'seg_ultra@empresareal.com.br', jsonb_build_object('company_name', 'Seguranca Ultra'), 'authenticated', 'authenticated', now());

UPDATE public.profiles SET role = 'ultra_admin' WHERE id = 'f2390000-0000-4000-8000-00000000000d';
UPDATE public.profiles SET empresa_id =
  (SELECT empresa_id FROM public.profiles WHERE id = 'f2390000-0000-4000-8000-00000000000a')
WHERE id = 'f2390000-0000-4000-8000-00000000000b';
INSERT INTO public.platform_settings (id, exigir_mfa_ultra_admin) VALUES ('default', true)
ON CONFLICT (id) DO UPDATE SET exigir_mfa_ultra_admin = true;

-- A abre dois chamados e sobe um anexo na própria pasta.
SELECT test_set_auth('f2390000-0000-4000-8000-00000000000a');
INSERT INTO public.feature_suggestions (id, tipo, titulo, descricao, created_by) VALUES
  ('f2390000-0000-4000-8000-0000000000f1', 'sugestao', 'Primeiro', 'Primeiro chamado', 'f2390000-0000-4000-8000-00000000000a'),
  ('f2390000-0000-4000-8000-0000000000f2', 'sugestao', 'Segundo', 'Segundo chamado', 'f2390000-0000-4000-8000-00000000000a');
SELECT lives_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES ('feedback-prints', 'f2390000-0000-4000-8000-00000000000a/do-a.png')$$,
  'A sobe anexo na própria pasta');
SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'com anexo', 'publica',
  '[{"path":"f2390000-0000-4000-8000-00000000000a/do-a.png"}]'::jsonb);

-- ---------------------------------------------------------------------------
-- Isolamento.
-- ---------------------------------------------------------------------------
SELECT test_set_auth('f2390000-0000-4000-8000-00000000000b');
SELECT is((SELECT count(*)::int FROM storage.objects
  WHERE name = 'f2390000-0000-4000-8000-00000000000a/do-a.png'), 0, 'colega não lê o anexo de A');

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000c');
SELECT is((SELECT count(*)::int FROM storage.objects
  WHERE name = 'f2390000-0000-4000-8000-00000000000a/do-a.png'), 0, 'outra empresa não lê o anexo de A');
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES ('feedback-prints', 'f2390000-0000-4000-8000-00000000000a/plantado.png')$$,
  '42501', NULL, 'não sobe arquivo na pasta de outro usuário');
SELECT throws_ok(
  $$INSERT INTO public.feature_suggestions (tipo, titulo, descricao, created_by)
    VALUES ('sugestao', 'Forjado', 'Em nome de A', 'f2390000-0000-4000-8000-00000000000a')$$,
  '42501', NULL, 'não abre chamado em nome de outro usuário');
SELECT throws_ok(
  $$INSERT INTO public.feature_suggestions (tipo, titulo, descricao, created_by, print_path)
    VALUES ('sugestao', 'Print alheio', 'x', 'f2390000-0000-4000-8000-00000000000c',
            'f2390000-0000-4000-8000-00000000000a/do-a.png')$$,
  '42501', NULL, 'chamado não aponta para o print de outro usuário');
SELECT lives_ok(
  $$UPDATE public.feature_suggestions SET descricao = 'invadido', created_by = 'f2390000-0000-4000-8000-00000000000c'
    WHERE id = 'f2390000-0000-4000-8000-0000000000f1'$$,
  'update de outra empresa não dá erro (e não alcança a linha)');
SELECT lives_ok(
  $$DELETE FROM public.feature_suggestions WHERE id = 'f2390000-0000-4000-8000-0000000000f1'$$,
  'delete de outra empresa não dá erro (e não alcança a linha)');

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000a');
SELECT lives_ok(
  $$DELETE FROM public.feature_suggestions WHERE id = 'f2390000-0000-4000-8000-0000000000f2'$$,
  'delete do próprio chamado não dá erro (e não apaga)');

SELECT test_set_postgres();
SELECT is(
  (SELECT descricao || '/' || created_by::text FROM public.feature_suggestions
   WHERE id = 'f2390000-0000-4000-8000-0000000000f1'),
  'Primeiro chamado/f2390000-0000-4000-8000-00000000000a',
  'o chamado de A segue intacto');
SELECT is((SELECT count(*)::int FROM public.feature_suggestions
  WHERE id = 'f2390000-0000-4000-8000-0000000000f2'), 1, 'cliente não apaga chamado');

-- O empresa_id vem do perfil mesmo quando o insert tenta outro.
UPDATE public.profiles SET empresa_id =
  (SELECT empresa_id FROM public.profiles WHERE id = 'f2390000-0000-4000-8000-00000000000c')
WHERE id = 'f2390000-0000-4000-8000-00000000000b';
SELECT test_set_auth('f2390000-0000-4000-8000-00000000000b');
INSERT INTO public.feature_suggestions (id, tipo, titulo, descricao, created_by, empresa_id)
VALUES ('f2390000-0000-4000-8000-0000000000f4', 'sugestao', 'Empresa forjada', 'x',
  'f2390000-0000-4000-8000-00000000000b', 'f2390000-0000-4000-8000-0000000000ff');
SELECT test_set_postgres();
SELECT is(
  (SELECT empresa_id FROM public.feature_suggestions WHERE id = 'f2390000-0000-4000-8000-0000000000f4'),
  (SELECT empresa_id FROM public.profiles WHERE id = 'f2390000-0000-4000-8000-00000000000b'),
  'empresa do chamado vem do perfil, não do client');

-- ---------------------------------------------------------------------------
-- Nota interna.
-- ---------------------------------------------------------------------------
INSERT INTO storage.objects (bucket_id, name)
VALUES ('feedback-prints', 'f2390000-0000-4000-8000-00000000000d/interno.png');

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000d');
SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'só a equipe', 'interna',
  '[{"path":"f2390000-0000-4000-8000-00000000000d/interno.png"}]'::jsonb,
  'f2390000-0000-4000-8000-0000000000e1');
SELECT is((SELECT count(*)::int FROM storage.objects
  WHERE name = 'f2390000-0000-4000-8000-00000000000d/interno.png'), 1, 'ultra lê o anexo da nota interna');

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000a');
SELECT is((SELECT count(*)::int FROM storage.objects
  WHERE name = 'f2390000-0000-4000-8000-00000000000d/interno.png'), 0, 'cliente não lê o anexo da nota interna');
SELECT isnt(
  public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'mesma chave', 'publica', '[]'::jsonb,
    'f2390000-0000-4000-8000-0000000000e1'),
  NULL, 'cliente reusa a chave de uma nota interna sem erro');
SELECT is(
  (SELECT conteudo FROM public.feature_suggestion_mensagens
   WHERE client_msg_id = 'f2390000-0000-4000-8000-0000000000e1'),
  'mesma chave', 'e a chave não devolve nem revela a nota interna');

-- ---------------------------------------------------------------------------
-- Formato do anexo, visibilidade e conteúdo.
-- ---------------------------------------------------------------------------
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'x', 'publica',
      '[{"path":"f2390000-0000-4000-8000-00000000000a/../f2390000-0000-4000-8000-00000000000d/interno.png"}]'::jsonb)$$,
  '22023', 'Anexo inválido', 'caminho com .. não escapa da própria pasta');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'x', 'publica',
      '[{"path":"f2390000-0000-4000-8000-00000000000a/pagina.svg"}]'::jsonb)$$,
  '22023', 'Anexo inválido', 'só imagem png, jpg ou webp');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'x', 'publica',
      '["f2390000-0000-4000-8000-00000000000a/do-a.png"]'::jsonb)$$,
  '22023', 'Anexo inválido', 'item precisa ser objeto');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'x', 'publica',
      '{"path":"f2390000-0000-4000-8000-00000000000a/do-a.png"}'::jsonb)$$,
  '22023', 'Anexo inválido', 'anexos precisa ser lista');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'x', 'publica',
      (SELECT jsonb_agg(jsonb_build_object('path', 'f2390000-0000-4000-8000-00000000000a/' || n || '.png'))
       FROM generate_series(1, 6) n))$$,
  '22023', 'Anexo inválido', 'no máximo 5 anexos');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'x', 'secreta')$$,
  '22023', 'Visibilidade inválida', 'visibilidade desconhecida é negada');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', '   ')$$,
  '23514', NULL, 'mensagem em branco é negada');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', repeat('a', 5001))$$,
  '23514', NULL, 'mensagem acima de 5000 caracteres é negada');

-- ---------------------------------------------------------------------------
-- Chamado encerrado.
-- ---------------------------------------------------------------------------
SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f2', 'antes de encerrar', 'publica',
  '[]'::jsonb, 'f2390000-0000-4000-8000-0000000000e2');

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000d');
UPDATE public.feature_suggestions SET status_atendimento = 'encerrado'
WHERE id = 'f2390000-0000-4000-8000-0000000000f2';

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000a');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f2', 'depois')$$,
  '22023', 'Chamado encerrado', 'cliente não responde chamado encerrado');
SELECT lives_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f2', 'antes de encerrar', 'publica',
      '[]'::jsonb, 'f2390000-0000-4000-8000-0000000000e2')$$,
  'retry de mensagem já gravada não falha depois do encerramento');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_mensagens
  WHERE chamado_id = 'f2390000-0000-4000-8000-0000000000f2'), 1, 'e não grava outra');

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000d');
SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f2', 'registro', 'interna');
SELECT is(
  (SELECT status_atendimento || '/' || (resolvido_em IS NOT NULL)::text FROM public.feature_suggestions
   WHERE id = 'f2390000-0000-4000-8000-0000000000f2'),
  'encerrado/true', 'nota interna não reabre o chamado encerrado');

-- ---------------------------------------------------------------------------
-- Limite de mensagens: 30 por hora, por autor, somando todos os chamados.
-- ---------------------------------------------------------------------------
SELECT test_set_postgres();
-- Mensagens antigas não contam.
INSERT INTO public.feature_suggestion_mensagens (chamado_id, autor_id, tipo_autor, conteudo, created_at)
SELECT 'f2390000-0000-4000-8000-0000000000f4', 'f2390000-0000-4000-8000-00000000000b', 'cliente',
  'antiga ' || n, now() - interval '2 hours'
FROM generate_series(1, 30) n;

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000b');
SELECT lives_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f4', 'depois de uma hora')$$,
  'mensagens de mais de uma hora atrás não contam');

-- A já enviou algumas acima: completa 30 na última hora.
SELECT test_set_auth('f2390000-0000-4000-8000-00000000000a');
SELECT lives_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'lote ' || n)
    FROM generate_series(1, 30 - (
      SELECT count(*)::int FROM public.feature_suggestion_mensagens
      WHERE autor_id = 'f2390000-0000-4000-8000-00000000000a' AND created_at > now() - interval '1 hour'
    )) n$$,
  'A envia até a trigésima');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_mensagens
  WHERE autor_id = 'f2390000-0000-4000-8000-00000000000a'), 30, 'são 30');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'a 31a')$$,
  '54000', NULL, 'a trigésima primeira é barrada');
INSERT INTO public.feature_suggestions (id, tipo, titulo, descricao, created_by) VALUES
  ('f2390000-0000-4000-8000-0000000000f5', 'sugestao', 'Outro', 'Outro chamado', 'f2390000-0000-4000-8000-00000000000a');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f5', 'por outro chamado')$$,
  '54000', NULL, 'trocar de chamado não zera o limite');
SELECT lives_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'mesma chave', 'publica',
      '[]'::jsonb, 'f2390000-0000-4000-8000-0000000000e1')$$,
  'retry no limite devolve a mensagem já gravada');

SELECT test_set_auth('f2390000-0000-4000-8000-00000000000d');
SELECT lives_ok(
  $$SELECT public.chamado_responder('f2390000-0000-4000-8000-0000000000f1', 'equipe ' || n)
    FROM generate_series(1, 31) n$$,
  'a equipe Pilar não tem esse limite');

SELECT * FROM finish();
ROLLBACK;
