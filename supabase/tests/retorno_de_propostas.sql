-- pgTAP: retorno de propostas (SPEC 180).
-- Cobre: a data do envio; 3 e 7 dias úteis; resposta e segundo contato param a cadência; versão nova
-- reinicia; a fila respeita validade e o combinado no lead; isolamento e permissão.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(21);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
CREATE FUNCTION pg_temp.fila() RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.agente_pendencias_detectar('a1800000-0000-0000-0000-0000000000a1') WHERE tipo = 'proposta_retorno';
$$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a1800000-0000-0000-0000-0000000000a1', 'Empresa A 180', NULL, true, '{"propostas": true, "leads": true}'),
  ('a1800000-0000-0000-0000-0000000000b1', 'Empresa B 180', NULL, true, '{"propostas": true, "leads": true}');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1800000-0000-0000-0000-000000000001', 'admin@a180.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1800000-0000-0000-0000-000000000003', 'admin@b180.test', '{}', 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1800000-0000-0000-0000-000000000001', 'a1800000-0000-0000-0000-0000000000a1', 'Dev', 'Local', 'admin@a180.test', 'admin', true),
  ('a1800000-0000-0000-0000-000000000003', 'a1800000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b180.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

SELECT is(public.somar_dias_uteis('2026-12-04', 3), '2026-12-09'::date, 'sexta mais três dias úteis é quarta');
SELECT is(public.somar_dias_uteis('2026-12-05', 1), '2026-12-07'::date, 'sábado mais um dia útil é segunda');
SELECT is(public.somar_dias_uteis('2026-12-07', 7), '2026-12-16'::date, 'sete dias úteis pulam um fim de semana');

SELECT pg_temp.como('a1800000-0000-0000-0000-000000000001');
INSERT INTO public.leads (id, empresa_id, nome) VALUES
  ('a1800000-0000-0000-0000-00000000e001', 'a1800000-0000-0000-0000-0000000000a1', 'Clínica Vitta');
INSERT INTO public.propostas (id, empresa_id, titulo, status, lead_id) VALUES
  ('a1800000-0000-0000-0000-0000000000f1', 'a1800000-0000-0000-0000-0000000000a1', 'Gases medicinais', 'rascunho', 'a1800000-0000-0000-0000-00000000e001');

SELECT set_config('role', 'authenticated', true);
SELECT is((SELECT count(*)::int FROM public.propostas_retorno), 0, 'rascunho não tem retorno');
UPDATE public.propostas SET status = 'enviada' WHERE id = 'a1800000-0000-0000-0000-0000000000f1';
SELECT isnt((SELECT enviada_em FROM public.propostas WHERE id = 'a1800000-0000-0000-0000-0000000000f1'), NULL, 'enviar grava a data');
SELECT is((SELECT retorno_em FROM public.propostas_retorno),
  public.somar_dias_uteis((now() AT TIME ZONE 'America/Sao_Paulo')::date, 3), 'primeiro retorno em três dias úteis');

SELECT set_config('role', 'postgres', true);
SELECT is(pg_temp.fila(), 0::bigint, 'antes do dia não entra na fila');
UPDATE public.propostas SET enviada_em = now() - interval '20 days' WHERE id = 'a1800000-0000-0000-0000-0000000000f1';
SELECT is(pg_temp.fila(), 1::bigint, 'no dia entra na fila');
UPDATE public.leads SET proximo_passo = 'Ligar', proximo_passo_em = current_date + 5 WHERE id = 'a1800000-0000-0000-0000-00000000e001';
SELECT is(pg_temp.fila(), 0::bigint, 'o que foi combinado no lead manda mais');
UPDATE public.leads SET proximo_passo = NULL, proximo_passo_em = NULL WHERE id = 'a1800000-0000-0000-0000-00000000e001';
UPDATE public.propostas SET validade = current_date - 2 WHERE id = 'a1800000-0000-0000-0000-0000000000f1';
SELECT is(pg_temp.fila(), 0::bigint, 'proposta vencida não pede retorno');
UPDATE public.propostas SET validade = NULL WHERE id = 'a1800000-0000-0000-0000-0000000000f1';

SELECT set_config('role', 'authenticated', true);
SELECT lives_ok($$INSERT INTO public.proposta_retornos (empresa_id, proposta_id, tipo, canal) VALUES
  ('a1800000-0000-0000-0000-0000000000a1', 'a1800000-0000-0000-0000-0000000000f1', 'contato', 'whatsapp')$$, 'registra o contato');
SELECT is((SELECT retorno_em FROM public.propostas_retorno),
  public.somar_dias_uteis((now() AT TIME ZONE 'America/Sao_Paulo')::date, 3), 'primeiro contato atrasado empurra o segundo');
INSERT INTO public.proposta_retornos (empresa_id, proposta_id, tipo, canal) VALUES
  ('a1800000-0000-0000-0000-0000000000a1', 'a1800000-0000-0000-0000-0000000000f1', 'contato', 'telefone');
SELECT is((SELECT retorno_em FROM public.propostas_retorno), NULL, 'depois de dois contatos a Pilar para de insistir');
DELETE FROM public.proposta_retornos WHERE canal = 'telefone';
INSERT INTO public.proposta_retornos (empresa_id, proposta_id, tipo, canal, texto) VALUES
  ('a1800000-0000-0000-0000-0000000000a1', 'a1800000-0000-0000-0000-0000000000f1', 'resposta', 'whatsapp', 'Vai decidir na sexta');
SELECT is((SELECT retorno_em FROM public.propostas_retorno), NULL, 'resposta registrada para a cadência');
SELECT isnt((SELECT respondida_em FROM public.propostas_retorno), NULL, 'e a lista sabe que o cliente respondeu');

SELECT set_config('role', 'postgres', true);
UPDATE public.proposta_retornos SET created_at = now() - interval '2 days';
UPDATE public.propostas SET enviada_em = now() - interval '1 day' WHERE id = 'a1800000-0000-0000-0000-0000000000f1';
SELECT is((SELECT contatos FROM public.propostas_retorno WHERE proposta_id = 'a1800000-0000-0000-0000-0000000000f1'), 0, 'envio novo recomeça a contagem');
UPDATE public.propostas SET enviada_em = NULL WHERE id = 'a1800000-0000-0000-0000-0000000000f1';
SELECT is((SELECT retorno_em FROM public.propostas_retorno WHERE proposta_id = 'a1800000-0000-0000-0000-0000000000f1'), NULL, 'sem data de envio não há prazo inventado');

SELECT pg_temp.como('a1800000-0000-0000-0000-000000000003');
SELECT set_config('role', 'authenticated', true);
SELECT is((SELECT count(*)::int FROM public.propostas_retorno), 0, 'outra empresa não vê a proposta');
SELECT is((SELECT count(*)::int FROM public.proposta_retornos), 0, 'nem os contatos');
SELECT throws_ok($$INSERT INTO public.proposta_retornos (empresa_id, proposta_id, tipo, canal) VALUES
  ('a1800000-0000-0000-0000-0000000000b1', 'a1800000-0000-0000-0000-0000000000f1', 'contato', 'email')$$, '42501', NULL, 'nem registra contato em proposta alheia');
SELECT set_config('role', 'anon', true);
SELECT throws_ok($$SELECT * FROM public.propostas_retorno$$, '42501', NULL, 'visitante não lê');

SELECT * FROM finish();
ROLLBACK;
