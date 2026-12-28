-- pgTAP: entrega prometida x entrega real por fornecedor (SPEC 216).
--
-- A função só lê: devolve os pedidos confirmados da empresa de quem chama, com a data
-- prometida e a data em que chegou tudo. Não devolve valores.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(10);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features)
VALUES
  ('00000000-0000-0000-0000-0000000216a1', 'Empresa A entregas pgtap', NULL, TRUE, '{"projetos": true, "obras": true}'::jsonb),
  ('00000000-0000-0000-0000-0000000216b1', 'Empresa B entregas pgtap', NULL, TRUE, '{"projetos": true, "obras": true}'::jsonb);

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at)
VALUES
  ('66666666-0000-0000-0000-000000216001', 'ent_a@pgtap.test', '{}'::jsonb, 'authenticated', 'authenticated', now()),
  ('66666666-0000-0000-0000-000000216002', 'ent_b@pgtap.test', '{}'::jsonb, 'authenticated', 'authenticated', now()),
  ('66666666-0000-0000-0000-000000216003', 'ent_c@pgtap.test', '{}'::jsonb, 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';

INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed)
VALUES
  ('66666666-0000-0000-0000-000000216001', '00000000-0000-0000-0000-0000000216a1', 'A', 'Admin', 'ent_a@pgtap.test', 'admin', TRUE),
  ('66666666-0000-0000-0000-000000216002', '00000000-0000-0000-0000-0000000216b1', 'B', 'Admin', 'ent_b@pgtap.test', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;

INSERT INTO public.obras (id, empresa_id, nome, status, created_by) VALUES
  ('77777777-0000-0000-0000-000000216001', '00000000-0000-0000-0000-0000000216a1', 'Obra entregas pgtap', 'planejada',
   '66666666-0000-0000-0000-000000216001');
INSERT INTO public.fornecedores (id, empresa_id, nome) VALUES
  ('99999999-0000-0000-0000-000000216001', '00000000-0000-0000-0000-0000000216a1', 'Fornecedor um pgtap'),
  ('99999999-0000-0000-0000-000000216002', '00000000-0000-0000-0000-0000000216a1', 'Fornecedor dois pgtap');
INSERT INTO public.obra_material (id, empresa_id, obra_id, nome, unidade, created_by) VALUES
  ('aaaaaaaa-0000-0000-0000-000000216001', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001', 'Cimento', 'saco',
   '66666666-0000-0000-0000-000000216001');

-- Proposta escrita como texto no pedido e ligada ao cadastro depois (Reconciliar).
INSERT INTO public.obra_cotacao (id, empresa_id, obra_id, descricao, tipo, created_by) VALUES
  ('88888888-0000-0000-0000-000000216001', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001',
   'Areia', 'item', '66666666-0000-0000-0000-000000216001');
INSERT INTO public.obra_cotacao_proposta (id, empresa_id, cotacao_id, fornecedor_id, valor, created_by) VALUES
  ('88888888-0000-0000-0000-000000216101', '00000000-0000-0000-0000-0000000216a1', '88888888-0000-0000-0000-000000216001',
   '99999999-0000-0000-0000-000000216002', 900, '66666666-0000-0000-0000-000000216001');

INSERT INTO pilar_compras.solicitacoes
  (id, empresa_id, obra_id, descricao, quantidade, unidade, solicitante_id, status, termos_compra, gasto_autorizado_em, confirmacao_fornecedor)
VALUES
  ('bbbbbbbb-0000-0000-0000-000000216001', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001',
   'Cimento em duas entregas', 100, 'saco', '66666666-0000-0000-0000-000000216001', 'aprovado',
   '{"fornecedor_id": "99999999-0000-0000-0000-000000216001", "quantidade": 100, "valor": 4000}', now(), '{"previsao_entrega": "2026-12-10"}'),
  ('bbbbbbbb-0000-0000-0000-000000216002', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001',
   'Cimento pela metade', 50, 'saco', '66666666-0000-0000-0000-000000216001', 'aprovado',
   '{"fornecedor_id": "99999999-0000-0000-0000-000000216001", "quantidade": 50, "valor": 2000}', now(), '{"previsao_entrega": "2026-12-05"}'),
  ('bbbbbbbb-0000-0000-0000-000000216003', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001',
   'Areia', 5, 'm3', '66666666-0000-0000-0000-000000216001', 'aprovado',
   '{"proposta_id": "88888888-0000-0000-0000-000000216101", "fornecedor_id": null, "quantidade": 5}', now(), '{"previsao_entrega": "2026-12-01"}'),
  ('bbbbbbbb-0000-0000-0000-000000216004', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001',
   'Ainda sem confirmar', 5, 'saco', '66666666-0000-0000-0000-000000216001', 'aprovado',
   '{"fornecedor_id": "99999999-0000-0000-0000-000000216001"}', now(), NULL);

INSERT INTO public.obra_material_mov (id, empresa_id, obra_id, obra_material_id, tipo, quantidade, data, created_by) VALUES
  ('cccccccc-0000-0000-0000-000000216001', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001', 'aaaaaaaa-0000-0000-0000-000000216001', 'entrada', 60, '2026-12-09', '66666666-0000-0000-0000-000000216001'),
  ('cccccccc-0000-0000-0000-000000216002', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001', 'aaaaaaaa-0000-0000-0000-000000216001', 'entrada', 40, '2026-12-12', '66666666-0000-0000-0000-000000216001'),
  ('cccccccc-0000-0000-0000-000000216003', '00000000-0000-0000-0000-0000000216a1', '77777777-0000-0000-0000-000000216001', 'aaaaaaaa-0000-0000-0000-000000216001', 'entrada', 25, '2026-12-05', '66666666-0000-0000-0000-000000216001');
INSERT INTO pilar_compras.recebimentos (id, solicitacao_id, movimento_id, obra_material_id, quantidade, data, recebido_por) VALUES
  ('dddddddd-0000-0000-0000-000000216001', 'bbbbbbbb-0000-0000-0000-000000216001', 'cccccccc-0000-0000-0000-000000216001', 'aaaaaaaa-0000-0000-0000-000000216001', 60, '2026-12-09', '66666666-0000-0000-0000-000000216001'),
  ('dddddddd-0000-0000-0000-000000216002', 'bbbbbbbb-0000-0000-0000-000000216001', 'cccccccc-0000-0000-0000-000000216002', 'aaaaaaaa-0000-0000-0000-000000216001', 40, '2026-12-12', '66666666-0000-0000-0000-000000216001'),
  ('dddddddd-0000-0000-0000-000000216003', 'bbbbbbbb-0000-0000-0000-000000216002', 'cccccccc-0000-0000-0000-000000216003', 'aaaaaaaa-0000-0000-0000-000000216001', 25, '2026-12-05', '66666666-0000-0000-0000-000000216001');

CREATE OR REPLACE FUNCTION pg_temp.como(p_user uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  PERFORM set_config('role', 'authenticated', true);
END; $$;

SELECT ok(NOT has_function_privilege('anon', 'public.rpc_fornecedor_entregas(uuid)', 'EXECUTE'),
  'visitante sem login não chama a função');

SELECT pg_temp.como('66666666-0000-0000-0000-000000216001');

SELECT is(jsonb_array_length(public.rpc_fornecedor_entregas()), 3, 'só pedidos confirmados entram');
SELECT is(
  (SELECT e->>'entregue_em' FROM jsonb_array_elements(public.rpc_fornecedor_entregas()) e WHERE e->>'pedido_id' = 'bbbbbbbb-0000-0000-0000-000000216001'),
  '2026-12-12', 'duas entregas: vale a data em que chegou tudo');
SELECT is(
  (SELECT e->>'entregue_em' FROM jsonb_array_elements(public.rpc_fornecedor_entregas()) e WHERE e->>'pedido_id' = 'bbbbbbbb-0000-0000-0000-000000216002'),
  NULL, 'entrega pela metade continua pendente');
SELECT is(
  (SELECT e->>'fornecedor_id' FROM jsonb_array_elements(public.rpc_fornecedor_entregas()) e WHERE e->>'pedido_id' = 'bbbbbbbb-0000-0000-0000-000000216003'),
  '99999999-0000-0000-0000-000000216002', 'fornecedor ligado depois entra na conta');
SELECT is(jsonb_array_length(public.rpc_fornecedor_entregas('99999999-0000-0000-0000-000000216001')), 2, 'filtra por fornecedor');
SELECT ok(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.rpc_fornecedor_entregas()) e WHERE e ? 'valor'),
  'não devolve valores');

SELECT pg_temp.como('66666666-0000-0000-0000-000000216002');
SELECT is(public.rpc_fornecedor_entregas(), '[]'::jsonb, 'outra empresa não vê os pedidos');
SELECT is(public.rpc_fornecedor_entregas('99999999-0000-0000-0000-000000216001'), '[]'::jsonb,
  'nem pedindo pelo id do fornecedor');

SELECT pg_temp.como('66666666-0000-0000-0000-000000216003');
SELECT throws_ok('SELECT public.rpc_fornecedor_entregas()', '42501', NULL, 'conta sem empresa é recusada');

SELECT * FROM finish();
ROLLBACK;
