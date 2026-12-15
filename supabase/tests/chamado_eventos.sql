-- pgTAP: histórico de eventos do chamado. A e B na mesma empresa, ultra admin com MFA.
-- O que testa acesso roda como authenticated: superuser ignora RLS.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(9);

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
  ('f2410000-0000-4000-8000-00000000000a', 'ev_a@empresareal.com.br', jsonb_build_object('company_name', 'Eventos Um'), 'authenticated', 'authenticated', now()),
  ('f2410000-0000-4000-8000-00000000000c', 'ev_c@empresareal.com.br', jsonb_build_object('company_name', 'Eventos Dois'), 'authenticated', 'authenticated', now()),
  ('f2410000-0000-4000-8000-00000000000d', 'ev_ultra@empresareal.com.br', jsonb_build_object('company_name', 'Eventos Ultra'), 'authenticated', 'authenticated', now());

UPDATE public.profiles SET role = 'ultra_admin' WHERE id = 'f2410000-0000-4000-8000-00000000000d';
INSERT INTO public.platform_settings (id, exigir_mfa_ultra_admin) VALUES ('default', true)
ON CONFLICT (id) DO UPDATE SET exigir_mfa_ultra_admin = true;

SELECT test_set_auth('f2410000-0000-4000-8000-00000000000a');
INSERT INTO public.feature_suggestions (id, tipo, titulo, descricao, created_by)
VALUES ('f2410000-0000-4000-8000-0000000000f1', 'sugestao', 'Um', 'Chamado um', 'f2410000-0000-4000-8000-00000000000a');

-- A equipe resolve, muda prioridade e responsável; o cliente responde e reabre.
SELECT test_set_auth('f2410000-0000-4000-8000-00000000000d');
UPDATE public.feature_suggestions SET status_atendimento = 'resolvido', prioridade = 'alta',
  responsavel_id = 'f2410000-0000-4000-8000-00000000000d'
WHERE id = 'f2410000-0000-4000-8000-0000000000f1';

SELECT test_set_auth('f2410000-0000-4000-8000-00000000000a');
SELECT public.chamado_responder('f2410000-0000-4000-8000-0000000000f1', 'ainda acontece');

SELECT test_set_auth('f2410000-0000-4000-8000-00000000000d');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_eventos
  WHERE chamado_id = 'f2410000-0000-4000-8000-0000000000f1'), 4,
  'ultra admin vê status, prioridade, responsável e a reabertura');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_eventos
  WHERE chamado_id = 'f2410000-0000-4000-8000-0000000000f1' AND reabertura), 1,
  'a volta de resolvido para aguardando_pilar conta como reabertura');
SELECT is((SELECT tipo_autor FROM public.feature_suggestion_eventos
  WHERE reabertura AND chamado_id = 'f2410000-0000-4000-8000-0000000000f1'), 'cliente',
  'a reabertura pela resposta é do cliente');
SELECT is((SELECT reabertura FROM public.feature_suggestion_eventos
  WHERE tipo = 'status' AND para = 'resolvido' AND chamado_id = 'f2410000-0000-4000-8000-0000000000f1'), false,
  'resolver não é reabertura');

-- O autor só vê mudanças de status.
SELECT test_set_auth('f2410000-0000-4000-8000-00000000000a');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_eventos), 2,
  'autor vê só os eventos de status');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_eventos WHERE tipo <> 'status'), 0,
  'autor não vê prioridade nem responsável');

-- Outra empresa não vê nada.
SELECT test_set_auth('f2410000-0000-4000-8000-00000000000c');
SELECT is((SELECT count(*)::int FROM public.feature_suggestion_eventos), 0, 'outra empresa não vê eventos');

-- Escrita direta é barrada e a história é imutável.
SELECT test_set_auth('f2410000-0000-4000-8000-00000000000a');
SELECT throws_ok(
  $$INSERT INTO public.feature_suggestion_eventos (chamado_id, tipo, para, tipo_autor)
    VALUES ('f2410000-0000-4000-8000-0000000000f1', 'status', 'novo', 'cliente')$$,
  '42501', NULL, 'cliente não escreve evento');

SELECT test_set_postgres();
SELECT throws_ok(
  $$UPDATE public.feature_suggestion_eventos SET para = 'novo'$$,
  '42501', 'Evento de chamado não pode ser alterado', 'evento é imutável');

SELECT * FROM finish();
ROLLBACK;
