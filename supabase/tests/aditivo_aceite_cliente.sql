-- Aditivo enviado ao portal: só o dono do projeto lê e responde, uma vez, o envio que leu.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(13);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features)
VALUES ('00000000-0000-0000-0000-0000000ad001', 'Empresa Aceite', NULL, TRUE,
        '{"projetos": true, "financeiro": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;

INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role)
VALUES ('dddddddd-0000-0000-0000-0000000ad001', 'socio_aceite@test.com', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed)
VALUES ('dddddddd-0000-0000-0000-0000000ad001', '00000000-0000-0000-0000-0000000ad001',
        'Socio', 'Aceite', 'socio_aceite@test.com', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('eeeeeeee-0000-0000-0000-0000000ad001', '00000000-0000-0000-0000-0000000ad001', 'Cliente Dono'),
  ('eeeeeeee-0000-0000-0000-0000000ad002', '00000000-0000-0000-0000-0000000ad001', 'Outro Cliente');

INSERT INTO public.projetos (id, empresa_id, nome, status, cliente_id, valor_contrato, data_inicio)
VALUES ('bbbbbbbb-0000-0000-0000-0000000ad001', '00000000-0000-0000-0000-0000000ad001',
        'Edificio Aceite', 'Em andamento', 'eeeeeeee-0000-0000-0000-0000000ad001', 9000, current_date + 35);

INSERT INTO public.cliente_portal_accounts
  (cliente_id, empresa_id, nome, email, senha_hash, ativo, token_sessao, token_expira_em)
VALUES
  ('eeeeeeee-0000-0000-0000-0000000ad001', '00000000-0000-0000-0000-0000000ad001', 'Dono', 'dono.aceite@test.com',
   'x', true, encode(digest('token-dono', 'sha256'), 'hex'), now() + interval '1 day'),
  ('eeeeeeee-0000-0000-0000-0000000ad002', '00000000-0000-0000-0000-0000000ad001', 'Outro', 'outro.aceite@test.com',
   'x', true, encode(digest('token-outro', 'sha256'), 'hex'), now() + interval '1 day');

SELECT set_config('request.jwt.claims',
  json_build_object('sub', 'dddddddd-0000-0000-0000-0000000ad001', 'role', 'authenticated')::text, true);
SELECT set_config('role', 'authenticated', true);

CREATE TEMP TABLE t_aditivo AS
SELECT public.rpc_criar_aditivo_projeto('bbbbbbbb-0000-0000-0000-0000000ad001',
  'Ajustar fachada', 'Nota interna com margem', 1500) AS id;
GRANT SELECT ON t_aditivo TO anon;

SELECT throws_ok(
  $$SELECT public.rpc_enviar_aditivo_cliente(id, 'Nova fachada', 'Pedido do cliente', 10, current_date - 3) FROM t_aditivo$$,
  'P0001', 'A data para responder precisa ser hoje ou depois',
  'não envia com data para responder no passado');
SELECT lives_ok(
  $$SELECT public.rpc_enviar_aditivo_cliente(id, 'Nova fachada', 'Pedido do cliente', 10, (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1) FROM t_aditivo$$,
  'envia o aditivo ao cliente');
SELECT throws_ok(
  $$UPDATE public.escopos SET impacto_prazo_dias = 90 WHERE id = (SELECT id FROM t_aditivo)$$,
  'P0001', 'Este aditivo já foi enviado ao cliente. Envie de novo para mudar o prazo.',
  'o prazo enviado não muda por baixo do cliente');

SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT set_config('role', 'anon', true);

SELECT is((SELECT count(*)::int FROM public.portal_listar_aditivos('token-outro')), 0,
  'outro cliente não vê o aditivo');
SELECT is((SELECT motivo FROM public.portal_listar_aditivos('token-dono')), 'Pedido do cliente',
  'o dono vê o motivo escrito para ele, não a nota interna');
SELECT throws_ok(
  $$SELECT public.portal_responder_aditivo('token-outro', id, 'aceito', 'Outra Pessoa', now()) FROM t_aditivo$$,
  'P0001', 'Aditivo não encontrado, já respondido, ou fora do seu acesso',
  'outro cliente não responde');
SELECT throws_ok(
  $$SELECT public.portal_responder_aditivo('token-dono', id, 'aceito', 'Maria Dona', now() - interval '1 day') FROM t_aditivo$$,
  'P0001', 'O aditivo foi atualizado. Recarregue a página e confira antes de responder.',
  'resposta a um envio antigo é recusada');
SELECT throws_ok(
  $$SELECT public.portal_responder_aditivo('token-dono', id, 'recusado', 'Maria Dona', now()) FROM t_aditivo$$,
  'P0001', 'Explique por que está recusando',
  'recusar exige comentário');
SELECT lives_ok(
  $$SELECT public.portal_responder_aditivo('token-dono', a.id, 'aceito', 'Maria Dona', p.enviado_em)
    FROM t_aditivo a, public.portal_listar_aditivos('token-dono') p$$,
  'o dono aceita');
SELECT throws_ok(
  $$SELECT public.portal_responder_aditivo('token-dono', id, 'aceito', 'Maria Dona', now()) FROM t_aditivo$$,
  'P0001', 'Aditivo não encontrado, já respondido, ou fora do seu acesso',
  'só responde uma vez');

RESET role;

SELECT is(
  (SELECT resposta_cliente || ':' || resposta_cliente_nome || ':' || status FROM public.escopos
    WHERE id = (SELECT id FROM t_aditivo)),
  'aceito:Maria Dona:pendente_aprovacao',
  'o aceite fica registrado e o escritório ainda aprova');
SELECT is(
  (SELECT count(*)::int FROM public.notificacoes
    WHERE tipo = 'aditivo_respondido' AND referencia_id = (SELECT id FROM t_aditivo)),
  1, 'o escritório é avisado da resposta');

UPDATE public.escopos SET resposta_cliente = NULL WHERE id = (SELECT id FROM t_aditivo);
SELECT public.notificar_aditivos_sem_resposta();
SELECT public.notificar_aditivos_sem_resposta();
SELECT is(
  (SELECT count(*)::int FROM public.notificacoes
    WHERE tipo = 'aditivo_sem_resposta' AND referencia_id = (SELECT id FROM t_aditivo)),
  1, 'avisa uma vez quando a data está chegando sem resposta');

SELECT * FROM finish();
ROLLBACK;
