-- Avisos ao cliente (SPEC 205): a conferência avisa uma vez por decisão; o lembrete só sai de
-- quem ligou o serviço, nunca depois do vencimento nem com comprovante em conferência.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(23);

INSERT INTO public.empresas (id, nome, email, owner_id, onboarding_completed, features) VALUES
  ('a2000000-0000-0000-0000-0000000000a1', 'Empresa Avisa', 'contato@avisa.test', NULL, TRUE, '{"financeiro": true, "projetos": true}'::jsonb),
  ('a2000000-0000-0000-0000-0000000000b1', 'Empresa Calada', 'contato@calada.test', NULL, TRUE, '{"financeiro": true, "projetos": true}'::jsonb)
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, features = EXCLUDED.features;
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('a2000000-0000-0000-0000-000000000001', 'admin@avisa.test', '{}'::jsonb, 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a2000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-0000000000a1', 'Ana', 'Admin', 'admin@avisa.test', 'admin', TRUE)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role;
INSERT INTO public.clientes (id, empresa_id, nome, email) VALUES
  ('a2000000-0000-0000-0000-00000000c001', 'a2000000-0000-0000-0000-0000000000a1', 'Cliente A', 'fin@clientea.test'),
  ('a2000000-0000-0000-0000-00000000c0b1', 'a2000000-0000-0000-0000-0000000000b1', 'Cliente B', 'fin@clienteb.test');
INSERT INTO public.projetos (id, empresa_id, nome, status, cliente_id, valor_contrato, data_inicio) VALUES
  ('a2000000-0000-0000-0000-00000000f001', 'a2000000-0000-0000-0000-0000000000a1', 'Projeto Avisa', 'Em andamento',
   'a2000000-0000-0000-0000-00000000c001', 9000, current_date);
INSERT INTO public.contas (id, empresa_id, nome, banco) VALUES
  ('a2000000-0000-0000-0000-00000000cc01', 'a2000000-0000-0000-0000-0000000000a1', 'Conta PJ', 'Banco');
INSERT INTO public.cliente_portal_accounts (cliente_id, empresa_id, nome, email, senha_hash, ativo) VALUES
  ('a2000000-0000-0000-0000-00000000c001', 'a2000000-0000-0000-0000-0000000000a1', 'Maria', 'maria@clientea.test', 'x', true),
  ('a2000000-0000-0000-0000-00000000c001', 'a2000000-0000-0000-0000-0000000000a1', 'Antigo', 'antigo@clientea.test', 'x', false);
INSERT INTO public.receitas (id, empresa_id, projeto_id, cliente_id, descricao, valor, data_vencimento, status) VALUES
  ('a2000000-0000-0000-0000-00000000e001', 'a2000000-0000-0000-0000-0000000000a1', 'a2000000-0000-0000-0000-00000000f001', 'a2000000-0000-0000-0000-00000000c001', 'Vence logo', 1000, current_date + 3, 'Pendente'),
  ('a2000000-0000-0000-0000-00000000e002', 'a2000000-0000-0000-0000-0000000000a1', 'a2000000-0000-0000-0000-00000000f001', 'a2000000-0000-0000-0000-00000000c001', 'Atrasada', 1000, current_date - 9, 'Atrasado'),
  ('a2000000-0000-0000-0000-00000000e003', 'a2000000-0000-0000-0000-0000000000a1', 'a2000000-0000-0000-0000-00000000f001', 'a2000000-0000-0000-0000-00000000c001', 'Com comprovante', 1000, current_date + 2, 'Pendente'),
  ('a2000000-0000-0000-0000-00000000e0b1', 'a2000000-0000-0000-0000-0000000000b1', NULL, 'a2000000-0000-0000-0000-00000000c0b1', 'Da B', 1000, current_date + 2, 'Pendente');
-- Data de São Paulo, como a função confere: das 21h à meia-noite current_date (UTC) já é amanhã, e o teste reprovava.
INSERT INTO public.pagamentos_informados (id, empresa_id, receita_id, cliente_id, informado_por_nome, data_pagamento, comprovante_path, comprovante_nome) VALUES
  ('a2000000-0000-0000-0000-0000000000e3', 'a2000000-0000-0000-0000-0000000000a1', 'a2000000-0000-0000-0000-00000000e003',
   'a2000000-0000-0000-0000-00000000c001', 'Maria', (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'x/y/z.pdf', 'z.pdf');

CREATE FUNCTION pg_temp.lembretes() RETURNS integer LANGUAGE sql AS $$
  SELECT count(*)::int FROM public.lembretes_para_enviar() l WHERE l.empresa_id::text LIKE 'a2000000%' $$;
CREATE FUNCTION pg_temp.avisos() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(a.status || ':' || a.cliente_email, ',') FROM public.conferencias_para_avisar() a
  WHERE a.empresa_id::text LIKE 'a2000000%' $$;
CREATE FUNCTION pg_temp.passar_tempo() RETURNS void LANGUAGE sql AS $$
  UPDATE public.pagamentos_informados SET decidido_em = now() - interval '3 minutes'
  WHERE id = 'a2000000-0000-0000-0000-0000000000e3' $$;

-- ---- lembrete
SELECT public.agente_pendencias_varrer('a2000000-0000-0000-0000-0000000000a1');
SELECT public.agente_pendencias_varrer('a2000000-0000-0000-0000-0000000000b1');
SELECT is((SELECT count(*)::int FROM public.cobrancas WHERE empresa_id::text LIKE 'a2000000%' AND etapa = 1), 3, 'os rascunhos existem');
SELECT is(pg_temp.lembretes(), 0, 'nasce desligado: nada sai sem alguém ligar');

SELECT set_config('request.jwt.claims', '{"sub":"a2000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SELECT set_config('role', 'authenticated', true);
SELECT is((SELECT ativo FROM public.agentes_servicos() WHERE servico = 'lembrete_vencimento'), false, 'a central mostra desligado');
SELECT lives_ok($$SELECT public.agente_servico_definir('lembrete_vencimento', true)$$, 'o administrador liga');
SELECT is((SELECT preparados FROM public.agentes_servicos() WHERE servico = 'lembrete_vencimento'), 2, 'e vê quantos estão na fila');
SELECT throws_ok($$SELECT * FROM public.lembretes_para_enviar()$$, '42501', NULL, 'usuário não lê a fila de envio');
SELECT throws_ok($$SELECT * FROM public.conferencias_para_avisar()$$, '42501', NULL, 'nem a de conferências');
SELECT set_config('role', 'postgres', true);

SELECT results_eq($$SELECT descricao, cliente_email, projeto_portal_id FROM public.lembretes_para_enviar() WHERE empresa_id::text LIKE 'a2000000%'$$,
  $$VALUES ('Vence logo', 'fin@clientea.test', 'a2000000-0000-0000-0000-00000000f001'::uuid)$$,
  'só a que vence, sem a atrasada, sem a que tem comprovante e sem a de outra empresa');

SELECT set_config('role', 'authenticated', true);
SELECT public.agente_servico_definir('cobranca', false);
SELECT set_config('role', 'postgres', true);
DELETE FROM public.cobrancas WHERE empresa_id = 'a2000000-0000-0000-0000-0000000000a1';
SELECT public.agente_pendencias_varrer('a2000000-0000-0000-0000-0000000000a1');
SELECT is((SELECT array_agg(DISTINCT etapa::int) FROM public.cobrancas WHERE empresa_id = 'a2000000-0000-0000-0000-0000000000a1'), ARRAY[1],
  'com "Preparar cobranças" pausado, só o lembrete é preparado');
SELECT is(pg_temp.lembretes(), 1, 'e continua saindo');

UPDATE public.cobrancas SET status = 'enviada', automatica = true, decidida_em = now()
  WHERE receita_id = 'a2000000-0000-0000-0000-00000000e001';
SELECT is(pg_temp.lembretes(), 0, 'enviado não repete');
SELECT set_config('role', 'authenticated', true);
SELECT is((SELECT evento FROM public.agentes_historico(p_servico => 'lembrete_vencimento')), 'lembrete_enviado', 'o envio automático aparece no histórico');
SELECT set_config('role', 'postgres', true);

-- ---- conferência
SELECT is(pg_temp.avisos(), NULL, 'em conferência não avisa');
SELECT set_config('role', 'authenticated', true);
SELECT public.rpc_decidir_pagamento_informado('a2000000-0000-0000-0000-0000000000e3', true, NULL, 'a2000000-0000-0000-0000-00000000cc01');
SELECT set_config('role', 'postgres', true);
SELECT is(pg_temp.avisos(), NULL, 'espera a janela do Desfazer');
SELECT pg_temp.passar_tempo();
SELECT is(pg_temp.avisos(), 'confirmado:maria@clientea.test', 'avisa só quem tem acesso ativo');
UPDATE public.pagamentos_informados SET cliente_avisado_status = 'confirmado' WHERE id = 'a2000000-0000-0000-0000-0000000000e3';
SELECT is(pg_temp.avisos(), NULL, 'avisado não repete');

UPDATE public.receitas SET status = 'Pendente', data_recebimento = NULL WHERE id = 'a2000000-0000-0000-0000-00000000e003';
SELECT is(pg_temp.avisos(), NULL, 'baixa desfeita não avisa');
UPDATE public.receitas SET status = 'Recebido', data_recebimento = current_date WHERE id = 'a2000000-0000-0000-0000-00000000e003';
SELECT pg_temp.passar_tempo();
SELECT is(pg_temp.avisos(), NULL, 'confirmar de novo não repete o e-mail');

UPDATE public.receitas SET status = 'Pendente', data_recebimento = NULL WHERE id = 'a2000000-0000-0000-0000-00000000e003';
SELECT set_config('role', 'authenticated', true);
SELECT public.rpc_decidir_pagamento_informado('a2000000-0000-0000-0000-0000000000e3', false, NULL, NULL, 'Valor diferente');
SELECT set_config('role', 'postgres', true);
SELECT pg_temp.passar_tempo();
SELECT is(pg_temp.avisos(), 'recusado:maria@clientea.test', 'mas a recusa depois da confirmação avisa');
UPDATE public.pagamentos_informados SET decidido_em = now() - interval '2 days' WHERE id = 'a2000000-0000-0000-0000-0000000000e3';
SELECT is(pg_temp.avisos(), NULL, 'decisão antiga não gera e-mail atrasado');

-- ---- recebimento parcial (SPEC 204)
INSERT INTO public.pagamentos_informados (id, empresa_id, receita_id, cliente_id, informado_por_nome, data_pagamento, comprovante_path, comprovante_nome) VALUES
  ('a2000000-0000-0000-0000-0000000000e2', 'a2000000-0000-0000-0000-0000000000a1', 'a2000000-0000-0000-0000-00000000e002',
   'a2000000-0000-0000-0000-00000000c001', 'Maria', current_date - 1, 'x/y/w.pdf', 'w.pdf');
SELECT set_config('role', 'authenticated', true);
SELECT lives_ok($$SELECT public.rpc_registrar_pagamento('receita', 'a2000000-0000-0000-0000-00000000e002', current_date,
  600, 'a2000000-0000-0000-0000-00000000cc01', 0, 0, 0, 1000)$$, 'o escritório recebe só uma parte');
SELECT set_config('role', 'postgres', true);
UPDATE public.pagamentos_informados SET decidido_em = now() - interval '3 minutes' WHERE id = 'a2000000-0000-0000-0000-0000000000e2';
SELECT results_eq($$SELECT status, valor, falta, pago_em FROM public.conferencias_para_avisar() WHERE informe_id = 'a2000000-0000-0000-0000-0000000000e2'$$,
  $$VALUES ('confirmado'::text, 600::numeric, 400::numeric, current_date)$$, 'o e-mail diz o que entrou e o que falta');
UPDATE public.receitas SET deleted_at = now() WHERE baixa_de_id = 'a2000000-0000-0000-0000-00000000e002';
SELECT is(pg_temp.avisos(), NULL, 'parcial excluído volta para conferir e não avisa');

SELECT * FROM finish();
ROLLBACK;
