-- SPEC 222: o cliente só vê a cópia enviada, só da obra dele, e "aberto" só conta quando foi ele que abriu.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(29);

INSERT INTO public.empresas (id, nome, onboarding_completed, features) VALUES
  ('00000000-0000-0000-0000-000000222001', 'Empresa A', true, '{"obras": true, "portal_cliente": true}'),
  ('00000000-0000-0000-0000-000000222002', 'Empresa B', true, '{"obras": true, "portal_cliente": true}')
ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features;
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('dddddddd-0000-0000-0000-000000222001', 'a222@test.com', '{}', 'authenticated', 'authenticated'),
  ('dddddddd-0000-0000-0000-000000222002', 'b222@test.com', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('dddddddd-0000-0000-0000-000000222001', '00000000-0000-0000-0000-000000222001', 'Ana', 'R', 'a222@test.com', 'admin', true),
  ('dddddddd-0000-0000-0000-000000222002', '00000000-0000-0000-0000-000000222002', 'Bia', 'S', 'b222@test.com', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.clientes (id, empresa_id, nome) VALUES
  ('eeeeeeee-0000-0000-0000-000000222001', '00000000-0000-0000-0000-000000222001', 'Dono'),
  ('eeeeeeee-0000-0000-0000-000000222002', '00000000-0000-0000-0000-000000222001', 'Outro');
INSERT INTO public.obras (id, empresa_id, nome, cliente_id, modelo_cobranca, visivel_portal, created_by) VALUES
  ('bbbbbbbb-0000-0000-0000-000000222001', '00000000-0000-0000-0000-000000222001', 'No portal',
   'eeeeeeee-0000-0000-0000-000000222001', 'administracao', true, 'dddddddd-0000-0000-0000-000000222001');
INSERT INTO public.cliente_portal_accounts (cliente_id, empresa_id, nome, email, senha_hash, ativo, token_sessao, token_expira_em)
VALUES
  ('eeeeeeee-0000-0000-0000-000000222001', '00000000-0000-0000-0000-000000222001', 'Dono', 'dono222@test.com', 'x', true,
   encode(digest('t222-dono', 'sha256'), 'hex'), now() + interval '1 day'),
  ('eeeeeeee-0000-0000-0000-000000222002', '00000000-0000-0000-0000-000000222001', 'Outro', 'outro222@test.com', 'x', true,
   encode(digest('t222-outro', 'sha256'), 'hex'), now() + interval '1 day');
SET LOCAL session_replication_role = 'replica';
INSERT INTO public.obra_registro (id, empresa_id, obra_id, autor_nome, data_registro, tipo, fotos, status, client_id) VALUES
  ('cccccccc-0000-0000-0000-000000222001', '00000000-0000-0000-0000-000000222001', 'bbbbbbbb-0000-0000-0000-000000222001',
   'Carlos', '2026-12-01', 'foto', ARRAY['a/1.jpg'], 'pronto', gen_random_uuid());
SET LOCAL session_replication_role = 'origin';

CREATE FUNCTION pg_temp.como(p text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', format('{"sub":"dddddddd-0000-0000-0000-00000022200%s","role":"authenticated"}', p), true);
$$;
CREATE FUNCTION pg_temp.ambiente() RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM public.obra_passaporte_ambiente $$;
CREATE FUNCTION pg_temp.enviar(p_planta jsonb DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
  SELECT public.obra_passaporte_enviar('bbbbbbbb-0000-0000-0000-000000222001', p_planta);
$$;
CREATE FUNCTION pg_temp.ve(p_token text, p_planta boolean DEFAULT false) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.portal_passaporte_obra(p_token, 'bbbbbbbb-0000-0000-0000-000000222001', p_planta);
$$;
CREATE FUNCTION pg_temp.mudou() RETURNS boolean LANGUAGE sql AS $$
  SELECT s.mudou FROM public.obra_passaporte_situacao('bbbbbbbb-0000-0000-0000-000000222001') s;
$$;

SELECT pg_temp.como('1');
SET LOCAL role authenticated;
SELECT throws_ok($$ SELECT pg_temp.enviar() $$, 'P0001', 'O passaporte ainda está vazio', 'passaporte vazio não vai');
INSERT INTO public.obra_passaporte_ambiente (obra_id, nome, area_m2) VALUES
  ('bbbbbbbb-0000-0000-0000-000000222001', 'Cozinha', 18);
INSERT INTO public.obra_passaporte_item (obra_id, ambiente_id, tipo, titulo) VALUES
  ('bbbbbbbb-0000-0000-0000-000000222001', pg_temp.ambiente(), 'material', 'Porcelanato');
INSERT INTO public.obra_passaporte_foto (obra_id, ambiente_id, registro_id, path) VALUES
  ('bbbbbbbb-0000-0000-0000-000000222001', pg_temp.ambiente(), 'cccccccc-0000-0000-0000-000000222001', 'a/1.jpg');

SELECT ok(pg_temp.ve('t222-dono') IS NULL, 'antes do envio o cliente não vê nada');
SELECT ok((SELECT s.no_portal AND s.enviado_em IS NULL AND NOT s.mudou
  FROM public.obra_passaporte_situacao('bbbbbbbb-0000-0000-0000-000000222001') s), 'a tela sabe que ainda não foi enviado');

SELECT pg_temp.como('2');
SELECT throws_ok($$ SELECT pg_temp.enviar() $$, '42501', NULL, 'outra empresa não envia');
SELECT is((SELECT count(*)::int FROM public.obra_passaporte_situacao('bbbbbbbb-0000-0000-0000-000000222001')), 0,
  'nem consulta a situação');
SELECT pg_temp.como('1');

RESET role;
UPDATE public.obras SET modelo_cobranca = 'preco_fechado' WHERE id = 'bbbbbbbb-0000-0000-0000-000000222001';
SET LOCAL role authenticated;
SELECT throws_ok($$ SELECT pg_temp.enviar() $$, 'P0001', 'Esta obra não aparece no portal do cliente', 'obra a preço fechado não envia');
RESET role;
UPDATE public.obras SET modelo_cobranca = 'administracao' WHERE id = 'bbbbbbbb-0000-0000-0000-000000222001';
SET LOCAL role authenticated;
SELECT throws_ok($$ SELECT pg_temp.enviar('[]') $$, 'P0001', 'A planta não pôde ser enviada', 'planta fora do formato é recusada');
SELECT lives_ok($$ SELECT pg_temp.enviar('{"pavs": []}') $$, 'envia');
SELECT is(pg_temp.mudou(), false, 'logo depois do envio nada mudou');

SELECT is(pg_temp.ve('t222-dono')#>>'{conteudo,ambientes,0,nome}', 'Cozinha', 'o dono lê');
SELECT is(jsonb_array_length(pg_temp.ve('t222-dono')#>'{conteudo,fotos}'), 1, 'com a foto escolhida');
SELECT ok(pg_temp.ve('t222-dono')->>'planta' IS NULL, 'a planta não pesa na tela');
SELECT ok(pg_temp.ve('t222-dono', true)->'planta' ? 'pavs', 'e vem quando é para o PDF');
SELECT ok(pg_temp.ve('t222-outro') IS NULL, 'outro cliente não lê');
SELECT throws_ok($$ SELECT pg_temp.ve('inventado') $$, 'P0001', 'Sessão inválida ou expirada', 'token inventado não entra');

UPDATE public.obra_passaporte_ambiente SET nome = 'Copa' WHERE id = pg_temp.ambiente();
SELECT is(pg_temp.ve('t222-dono')#>>'{conteudo,ambientes,0,nome}', 'Cozinha', 'mudança do escritório não chega sozinha ao cliente');
SELECT is(pg_temp.mudou(), true, 'e a tela avisa que mudou');

SELECT public.portal_passaporte_visto('t222-outro', 'bbbbbbbb-0000-0000-0000-000000222001');
SELECT set_config('pgtap.t', public.portal_iniciar_previa('eeeeeeee-0000-0000-0000-000000222001'), true);
SELECT ok(pg_temp.ve(current_setting('pgtap.t')) IS NOT NULL, 'a prévia do escritório lê');
SELECT public.portal_passaporte_visto(current_setting('pgtap.t'), 'bbbbbbbb-0000-0000-0000-000000222001');
SELECT ok((SELECT vista_em IS NULL FROM public.obra_passaporte_envio), 'nem a prévia nem outro cliente contam como aberto');
SELECT public.portal_passaporte_visto('t222-dono', 'bbbbbbbb-0000-0000-0000-000000222001');
SELECT is((SELECT vista_por_nome FROM public.obra_passaporte_envio), 'Dono', 'o dono conta');

SELECT lives_ok($$ SELECT pg_temp.enviar() $$, 'envia de novo');
SELECT is(pg_temp.ve('t222-dono')#>>'{conteudo,ambientes,0,nome}', 'Copa', 'o cliente passa a ver a versão nova');
SELECT ok((SELECT vista_em IS NULL FROM public.obra_passaporte_envio), 'que ele ainda não abriu');
SELECT throws_ok($$ UPDATE public.obra_passaporte_envio SET enviado_em = now() $$, '42501', NULL, 'a cópia não se edita direto');

RESET role;
UPDATE public.obras SET modelo_cobranca = 'preco_fechado' WHERE id = 'bbbbbbbb-0000-0000-0000-000000222001';
SELECT ok(pg_temp.ve('t222-dono') IS NULL, 'obra que vira preço fechado some do portal');
UPDATE public.obras SET modelo_cobranca = 'administracao' WHERE id = 'bbbbbbbb-0000-0000-0000-000000222001';
DELETE FROM public.obra_registro WHERE id = 'cccccccc-0000-0000-0000-000000222001';
SELECT is(pg_temp.ve('t222-dono')#>'{conteudo,fotos}', '[]'::jsonb, 'foto de registro apagado sai da cópia');

SET LOCAL role authenticated;
SELECT pg_temp.como('2');
SELECT public.obra_passaporte_retirar('bbbbbbbb-0000-0000-0000-000000222001');
SELECT ok(pg_temp.ve('t222-dono') IS NOT NULL, 'outra empresa não tira do portal');
SELECT pg_temp.como('1');
SELECT lives_ok($$ SELECT public.obra_passaporte_retirar('bbbbbbbb-0000-0000-0000-000000222001') $$, 'tira do portal');
SELECT ok(pg_temp.ve('t222-dono') IS NULL, 'e o cliente deixa de ver');

SELECT * FROM finish();
ROLLBACK;
