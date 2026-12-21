-- pgTAP: chamados com conversa (migration 20261237000000). Cenário: A e B na mesma
-- empresa, C em outra, um ultra admin (com e sem MFA) e sessão anônima. Tudo que testa
-- acesso roda como authenticated/anon: superuser ignora RLS.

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
  ('f2370000-0000-4000-8000-00000000000a', 'chamado_a@empresareal.com.br', jsonb_build_object('company_name', 'Chamados Um'), 'authenticated', 'authenticated', now()),
  ('f2370000-0000-4000-8000-00000000000b', 'chamado_b@empresareal.com.br', jsonb_build_object('company_name', 'Chamados B'), 'authenticated', 'authenticated', now()),
  ('f2370000-0000-4000-8000-00000000000c', 'chamado_c@empresareal.com.br', jsonb_build_object('company_name', 'Chamados Dois'), 'authenticated', 'authenticated', now()),
  ('f2370000-0000-4000-8000-00000000000d', 'chamado_ultra@empresareal.com.br', jsonb_build_object('company_name', 'Chamados Ultra'), 'authenticated', 'authenticated', now());

UPDATE public.profiles SET role = 'ultra_admin' WHERE id = 'f2370000-0000-4000-8000-00000000000d';
UPDATE public.profiles SET empresa_id =
  (SELECT empresa_id FROM public.profiles WHERE id = 'f2370000-0000-4000-8000-00000000000a')
WHERE id = 'f2370000-0000-4000-8000-00000000000b';
INSERT INTO public.platform_settings (id, exigir_mfa_ultra_admin) VALUES ('default', true)
ON CONFLICT (id) DO UPDATE SET exigir_mfa_ultra_admin = true;

-- A abre um chamado tentando escolher o que é do servidor.
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000a');

INSERT INTO public.feature_suggestions
  (id, tipo, titulo, descricao, created_by, status_interno, status_atendimento, prioridade, protocolo, responsavel_id)
VALUES
  ('f2370000-0000-4000-8000-0000000000f1', 'sugestao', 'Exportar obra', 'Queria exportar a obra',
   'f2370000-0000-4000-8000-00000000000a', 'resolvido', 'resolvido', 'urgente', 'CH-FALSO',
   'f2370000-0000-4000-8000-00000000000d');

SELECT is(
  (SELECT status_interno || '/' || status_atendimento || '/' || prioridade || '/' || categoria
   FROM public.feature_suggestions WHERE id = 'f2370000-0000-4000-8000-0000000000f1'),
  'novo/novo/normal/sugestao',
  'o servidor define o estado inicial e a categoria herda o tipo');

SELECT ok(
  (SELECT protocolo ~ '^CH-\d{4}-\d{6}$' AND responsavel_id IS NULL
   FROM public.feature_suggestions WHERE id = 'f2370000-0000-4000-8000-0000000000f1'),
  'protocolo gerado no servidor e sem responsável forjado');

SELECT lives_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'Segue o detalhe')$$,
  'A responde o próprio chamado');

SELECT is(
  (SELECT tipo_autor || '/' || autor_id::text FROM public.feature_suggestion_mensagens
   WHERE conteudo = 'Segue o detalhe'),
  'cliente/f2370000-0000-4000-8000-00000000000a',
  'autor e papel vêm da sessão');

SELECT throws_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'nota', 'interna')$$,
  '42501', NULL, 'cliente não cria nota interna');

SELECT throws_ok(
  $$INSERT INTO public.feature_suggestion_mensagens (chamado_id, autor_id, tipo_autor, conteudo)
    VALUES ('f2370000-0000-4000-8000-0000000000f1', 'f2370000-0000-4000-8000-00000000000d', 'pilar', 'forjada')$$,
  '42501', NULL, 'insert direto é negado (ninguém se passa pela Pilar)');

SELECT throws_ok(
  $$UPDATE public.feature_suggestion_mensagens SET conteudo = 'editada'$$,
  '42501', NULL, 'cliente não edita mensagem');

SELECT throws_ok(
  $$DELETE FROM public.feature_suggestion_mensagens$$,
  '42501', NULL, 'cliente não apaga mensagem');

UPDATE public.feature_suggestions SET status_atendimento = 'encerrado'
WHERE id = 'f2370000-0000-4000-8000-0000000000f1';

SELECT is(
  (SELECT status_atendimento FROM public.feature_suggestions WHERE id = 'f2370000-0000-4000-8000-0000000000f1'),
  'aguardando_pilar',
  'cliente não altera o status na tabela');

SELECT throws_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'x', 'publica',
      '[{"path":"f2370000-0000-4000-8000-00000000000b/alheio.png"}]'::jsonb)$$,
  '22023', NULL, 'anexo fora da própria pasta é negado');

SELECT is(
  public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'com retry', 'publica', '[]'::jsonb,
    'f2370000-0000-4000-8000-0000000000e1'),
  public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'com retry', 'publica', '[]'::jsonb,
    'f2370000-0000-4000-8000-0000000000e1'),
  'retry com a mesma chave devolve a mesma mensagem');

-- B: mesma empresa, outro autor.
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000b');
SELECT is((SELECT count(*)::int FROM public.feature_suggestions
  WHERE id = 'f2370000-0000-4000-8000-0000000000f1'), 0, 'B não vê o chamado de A');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_mensagens), 0, 'B não vê as mensagens de A');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'intruso')$$,
  '42501', NULL, 'B não responde o chamado de A');

-- C: outra empresa.
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000c');
SELECT is((SELECT count(*)::int FROM public.feature_suggestions
  WHERE id = 'f2370000-0000-4000-8000-0000000000f1'), 0, 'C não vê o chamado de A');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_mensagens), 0, 'C não vê as mensagens de A');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'intruso')$$,
  '42501', NULL, 'C não responde o chamado de A');

-- Ultra admin sem MFA não tem poder nenhum sobre o chamado alheio.
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000d', 'aal1');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_mensagens), 0, 'ultra sem MFA não lê mensagens');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'sem mfa')$$,
  '42501', NULL, 'ultra sem MFA não responde');

-- Ultra admin com MFA.
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000d');
SELECT lives_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'segredo interno', 'interna')$$,
  'ultra cria nota interna');
SELECT is(
  (SELECT status_atendimento || '/' || (primeira_resposta_em IS NULL)::text
   FROM public.feature_suggestions WHERE id = 'f2370000-0000-4000-8000-0000000000f1'),
  'aguardando_pilar/true',
  'nota interna não muda status nem conta como resposta');
SELECT lives_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'Vamos fazer')$$,
  'ultra responde o cliente');
SELECT is(
  (SELECT status_atendimento || '/' || status_interno || '/' || (primeira_resposta_em IS NOT NULL)::text
   FROM public.feature_suggestions WHERE id = 'f2370000-0000-4000-8000-0000000000f1'),
  'aguardando_cliente/novo/true',
  'resposta pública aguarda o cliente e não toca o status de desenvolvimento');
SELECT throws_ok(
  $$UPDATE public.feature_suggestions SET responsavel_id = 'f2370000-0000-4000-8000-00000000000b'
    WHERE id = 'f2370000-0000-4000-8000-0000000000f1'$$,
  '22023', NULL, 'responsável precisa ser da equipe Pilar');

UPDATE public.feature_suggestions SET status_atendimento = 'resolvido'
WHERE id = 'f2370000-0000-4000-8000-0000000000f1';
SELECT ok(
  (SELECT resolvido_em IS NOT NULL FROM public.feature_suggestions
   WHERE id = 'f2370000-0000-4000-8000-0000000000f1'),
  'resolver marca o horário');

-- A de novo: vê só o público, foi avisado sem o conteúdo, e reabre ao responder.
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000a');
SELECT is(
  (SELECT count(*)::int FROM public.feature_suggestion_mensagens WHERE visibilidade = 'interna'), 0,
  'A não lê a nota interna');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_mensagens), 3, 'A lê as mensagens públicas');

SELECT test_set_postgres();
SELECT is(
  (SELECT count(*)::int FROM public.notificacoes
   WHERE destinatario_id = 'f2370000-0000-4000-8000-00000000000a' AND tipo = 'chamado_resposta'
     AND mensagem = 'Abra o chamado para ler a mensagem.'),
  1, 'um aviso ao cliente, sem conteúdo e sem a nota interna');

SELECT test_set_auth('f2370000-0000-4000-8000-00000000000a');
SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'Voltou a acontecer');
SELECT is(
  (SELECT status_atendimento || '/' || (resolvido_em IS NULL)::text
   FROM public.feature_suggestions WHERE id = 'f2370000-0000-4000-8000-0000000000f1'),
  'aguardando_pilar/true',
  'resposta do cliente reabre o chamado resolvido');

-- Anexo de resposta pública: o autor do chamado lê o objeto na pasta da Pilar; outros não.
SELECT test_set_postgres();
INSERT INTO storage.objects (bucket_id, name)
VALUES ('feedback-prints', 'f2370000-0000-4000-8000-00000000000d/resposta.png');
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000d');
SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'Veja a imagem', 'publica',
  '[{"path":"f2370000-0000-4000-8000-00000000000d/resposta.png"}]'::jsonb);
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000a');
SELECT is((SELECT count(*)::int FROM storage.objects
  WHERE bucket_id = 'feedback-prints' AND name = 'f2370000-0000-4000-8000-00000000000d/resposta.png'),
  1, 'A lê o anexo da resposta pública');
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000c');
SELECT is((SELECT count(*)::int FROM storage.objects
  WHERE bucket_id = 'feedback-prints' AND name = 'f2370000-0000-4000-8000-00000000000d/resposta.png'),
  0, 'C não lê o anexo');

-- Trocou de empresa: deixa de ver o histórico.
SELECT test_set_postgres();
UPDATE public.profiles SET empresa_id =
  (SELECT empresa_id FROM public.profiles WHERE id = 'f2370000-0000-4000-8000-00000000000c')
WHERE id = 'f2370000-0000-4000-8000-00000000000a';
SELECT test_set_auth('f2370000-0000-4000-8000-00000000000a');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_mensagens), 0, 'fora da empresa original não lê');

-- Sem sessão.
SELECT test_set_postgres();
SELECT set_config('role', 'anon', true);
SELECT throws_ok(
  $$SELECT count(*) FROM public.feature_suggestion_mensagens$$,
  '42501', NULL, 'anônimo não lê mensagens');
SELECT throws_ok(
  $$SELECT public.chamado_responder('f2370000-0000-4000-8000-0000000000f1', 'anon')$$,
  '42501', NULL, 'anônimo não executa a RPC');

-- Exclusão LGPD: apagar o chamado leva a conversa.
SELECT test_set_postgres();
DELETE FROM public.feature_suggestions WHERE id = 'f2370000-0000-4000-8000-0000000000f1';
SELECT is(
  (SELECT count(*)::int FROM public.feature_suggestion_mensagens
   WHERE chamado_id = 'f2370000-0000-4000-8000-0000000000f1'),
  0, 'mensagens somem junto com o chamado');

SELECT * FROM finish();
ROLLBACK;
