-- Uma empresa não referencia registros de outra, e portal e Campo não cruzam empresas.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(16);

INSERT INTO public.empresas (id,nome,owner_id,onboarding_completed,features) VALUES
 ('7a000000-0000-0000-0000-000000000001','Isolamento A',NULL,true,'{"projetos":true,"financeiro":true,"portal_cliente":true,"obras":true,"propostas":true}'::jsonb),
 ('7b000000-0000-0000-0000-000000000001','Isolamento B',NULL,true,'{"projetos":true,"financeiro":true,"portal_cliente":true,"obras":true,"propostas":true}'::jsonb);

INSERT INTO auth.users (id,email,raw_user_meta_data,aud,role,email_confirmed_at) VALUES
 ('7a000000-0000-0000-0000-000000000002','isolamento-a@test.invalid','{}'::jsonb,'authenticated','authenticated',now()),
 ('7b000000-0000-0000-0000-000000000002','isolamento-b@test.invalid','{}'::jsonb,'authenticated','authenticated',now());

INSERT INTO public.profiles (id,empresa_id,first_name,email,role,onboarding_completed) VALUES
 ('7a000000-0000-0000-0000-000000000002','7a000000-0000-0000-0000-000000000001','A','isolamento-a@test.invalid','admin',true),
 ('7b000000-0000-0000-0000-000000000002','7b000000-0000-0000-0000-000000000001','B','isolamento-b@test.invalid','admin',true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role, onboarding_completed = true;

INSERT INTO public.clientes (id,empresa_id,nome,created_by) VALUES
 ('7a000000-0000-0000-0000-000000000003','7a000000-0000-0000-0000-000000000001','Cliente A','7a000000-0000-0000-0000-000000000002'),
 ('7b000000-0000-0000-0000-000000000003','7b000000-0000-0000-0000-000000000001','Cliente B','7b000000-0000-0000-0000-000000000002');

INSERT INTO public.projetos (id,empresa_id,cliente_id,nome,created_by) VALUES
 ('7a000000-0000-0000-0000-000000000004','7a000000-0000-0000-0000-000000000001','7a000000-0000-0000-0000-000000000003','Projeto A','7a000000-0000-0000-0000-000000000002'),
 ('7b000000-0000-0000-0000-000000000004','7b000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000003','Projeto B','7b000000-0000-0000-0000-000000000002');

INSERT INTO public.obras (id,empresa_id,cliente_id,nome,modelo_cobranca,visivel_portal,created_by) VALUES
 ('7b000000-0000-0000-0000-000000000005','7b000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000003','Obra B','administracao',true,'7b000000-0000-0000-0000-000000000002');

SELECT set_config('request.jwt.claims',
  json_build_object('sub','7a000000-0000-0000-0000-000000000002','role','authenticated')::text,true);
SELECT set_config('request.jwt.claim.sub','7a000000-0000-0000-0000-000000000002',true);
SELECT set_config('role','authenticated',true);

-- A empresa A tentando apontar para registros da B.
SELECT throws_ok($$INSERT INTO public.cliente_portal_accounts (cliente_id,empresa_id,nome,email)
  VALUES ('7b000000-0000-0000-0000-000000000003','7a000000-0000-0000-0000-000000000001','x','intruso@test.invalid')$$,
  '42501', NULL, 'não cria acesso ao portal para cliente de outra empresa');
SELECT throws_ok($$INSERT INTO public.portal_entregas (empresa_id,projeto_id,titulo,status)
  VALUES ('7a000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000004','x','pendente')$$,
  '42501', NULL, 'não cria entrega em projeto de outra empresa');
SELECT throws_ok($$INSERT INTO public.receitas (empresa_id,projeto_id,descricao,valor,data_vencimento,created_by)
  VALUES ('7a000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000004','x',1,current_date,'7a000000-0000-0000-0000-000000000002')$$,
  '42501', NULL, 'não cria cobrança em projeto de outra empresa');
SELECT throws_ok($$INSERT INTO public.propostas (empresa_id,cliente_id,titulo,created_by)
  VALUES ('7a000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000003','x','7a000000-0000-0000-0000-000000000002')$$,
  '42501', NULL, 'não cria proposta para cliente de outra empresa');
SELECT throws_ok($$INSERT INTO public.projetos (empresa_id,cliente_id,nome,created_by)
  VALUES ('7a000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000003','x','7a000000-0000-0000-0000-000000000002')$$,
  '42501', NULL, 'não cria projeto para cliente de outra empresa');
SELECT throws_ok($$INSERT INTO public.obra_registro (empresa_id,obra_id,client_id,autor_nome,data_registro,tipo,status)
  VALUES ('7a000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000005',gen_random_uuid(),'x',current_date,'texto','pronto')$$,
  '42501', NULL, 'não cria registro em obra de outra empresa');

-- Uso legítimo continua passando.
SELECT lives_ok($$INSERT INTO public.portal_entregas (id,empresa_id,projeto_id,titulo,status)
  VALUES ('7a000000-0000-0000-0000-000000000006','7a000000-0000-0000-0000-000000000001','7a000000-0000-0000-0000-000000000004','ok','pendente')$$,
  'entrega no próprio projeto passa');
SELECT throws_ok($$UPDATE public.portal_entregas SET projeto_id='7b000000-0000-0000-0000-000000000004'
  WHERE id='7a000000-0000-0000-0000-000000000006'$$,
  '42501', NULL, 'não move entrega para projeto de outra empresa');
SELECT lives_ok($$INSERT INTO public.cliente_portal_accounts (cliente_id,empresa_id,nome,email)
  VALUES ('7a000000-0000-0000-0000-000000000003','7a000000-0000-0000-0000-000000000001','ok','cliente-a@test.invalid')$$,
  'acesso para o próprio cliente passa');
SELECT throws_ok($$UPDATE public.cliente_portal_accounts SET senha_hash='x' WHERE email='cliente-a@test.invalid'$$,
  '42501', NULL, 'escritório não define a senha do cliente direto');

SELECT set_config('role','postgres',true);

-- Linhas cruzadas que já existissem: as funções de convidado não as mostram.
INSERT INTO public.cliente_portal_accounts (cliente_id,empresa_id,nome,email,senha_hash,ativo,must_change_password,token_sessao,token_expira_em)
VALUES ('7b000000-0000-0000-0000-000000000003','7b000000-0000-0000-0000-000000000001','Cliente B','cliente-b@test.invalid','x',true,false,
  encode(extensions.digest('token-b','sha256'),'hex'), now() + interval '1 day');
INSERT INTO public.campo_accounts (empresa_id,obra_id,nome,email,senha_hash,ativo,must_change_senha,token_sessao,token_expira_em)
VALUES ('7b000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000005','Campo B','campo-b@test.invalid','x',true,false,
  encode(extensions.digest('campo-b','sha256'),'hex'), now() + interval '1 day');

SET session_replication_role = replica;
INSERT INTO public.portal_entregas (id,empresa_id,projeto_id,titulo,status)
VALUES ('7a000000-0000-0000-0000-000000000007','7a000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000004','cruzada','pendente');
INSERT INTO public.obra_registro (empresa_id,obra_id,client_id,autor_nome,data_registro,tipo,status)
VALUES ('7a000000-0000-0000-0000-000000000001','7b000000-0000-0000-0000-000000000005',gen_random_uuid(),'cruzado',current_date,'texto','pronto');
SET session_replication_role = origin;

SELECT is((SELECT count(*)::int FROM public.portal_listar_entregas('token-b','7b000000-0000-0000-0000-000000000004')), 0,
  'portal não lista entrega cruzada');
SELECT is((SELECT count(*)::int FROM public.portal_listar_solicitacoes('token-b',NULL,NULL)), 0,
  'portal não lista solicitação cruzada');
SELECT throws_ok($$SELECT public.portal_aprovar_entrega('token-b','7a000000-0000-0000-0000-000000000007')$$,
  'P0001', NULL, 'portal não aprova entrega cruzada');
SELECT throws_ok($$SELECT public.portal_solicitar_revisao_entrega('token-b','7a000000-0000-0000-0000-000000000007','x')$$,
  'P0001', NULL, 'portal não responde entrega cruzada');
SELECT is((SELECT json_array_length(public.campo_listar_registros('campo-b')->'registros')), 0,
  'Campo não lista registro cruzado');

-- Toda referência entre tabelas de empresa tem a trava (pega FK criada depois).
SELECT is(
  (SELECT count(*)::int
     FROM pg_constraint con
     JOIN pg_class c ON c.oid = con.conrelid AND c.relnamespace = 'public'::regnamespace
     JOIN pg_class p ON p.oid = con.confrelid AND p.relnamespace = 'public'::regnamespace
     JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = con.conkey[1]
    WHERE con.contype = 'f' AND array_length(con.conkey,1) = 1 AND c.relkind IN ('r','p') AND NOT c.relispartition
      AND a.attname <> 'empresa_id' AND p.relname NOT IN ('profiles','empresas')
      AND EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid=c.oid AND x.attname='empresa_id' AND NOT x.attisdropped)
      AND (p.relname='projeto_disciplinas' OR EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid=p.oid AND x.attname='empresa_id' AND NOT x.attisdropped))
      AND NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid=c.oid AND t.tgname = left('zz_mesma_empresa_' || a.attname, 63))),
  0, 'nenhuma FK entre tabelas de empresa sem a trava');

SELECT * FROM finish();
ROLLBACK;
