BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(9);

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features)
VALUES ('a1490000-0000-0000-0000-0000000000a1', 'Caixa teste A', NULL, TRUE, '{"financeiro":true}'::jsonb),
       ('a1490000-0000-0000-0000-0000000000b1', 'Caixa teste B', NULL, TRUE, '{"financeiro":true}'::jsonb);
INSERT INTO public.contas (id, empresa_id, nome, banco, saldo_inicial)
VALUES ('a1490000-0000-0000-0000-00000000c001', 'a1490000-0000-0000-0000-0000000000a1', 'Conta A', 'Teste', 100),
       ('a1490000-0000-0000-0000-00000000c002', 'a1490000-0000-0000-0000-0000000000b1', 'Conta B', 'Teste', 0);
INSERT INTO public.receitas (id, empresa_id, descricao, valor, status, data_vencimento, conta_id)
VALUES ('a1490000-0000-0000-0000-00000000e001', 'a1490000-0000-0000-0000-0000000000a1', 'Recebimento previsto', 50, 'Pendente', CURRENT_DATE + 2, 'a1490000-0000-0000-0000-00000000c001');
INSERT INTO public.despesas (id, empresa_id, descricao, valor, status, data_vencimento, conta_id)
VALUES ('a1490000-0000-0000-0000-00000000d001', 'a1490000-0000-0000-0000-0000000000a1', 'Pagamento previsto', 300, 'Pendente', CURRENT_DATE + 5, 'a1490000-0000-0000-0000-00000000c001'),
       ('a1490000-0000-0000-0000-00000000d002', 'a1490000-0000-0000-0000-0000000000a1', 'Fora da janela', 900, 'Pendente', CURRENT_DATE + 10, 'a1490000-0000-0000-0000-00000000c001'),
       ('a1490000-0000-0000-0000-00000000d003', 'a1490000-0000-0000-0000-0000000000b1', 'Outra empresa', 550, 'Pendente', CURRENT_DATE + 1, 'a1490000-0000-0000-0000-00000000c002');
-- Importado sem conta: entra apenas como pendência de qualidade, não no saldo da conta.
INSERT INTO public.receitas (id, empresa_id, descricao, valor, status, data_recebimento, import_line_hash)
VALUES ('a1490000-0000-0000-0000-00000000e003', 'a1490000-0000-0000-0000-0000000000a1', 'Importação recente', 20, 'Recebido', CURRENT_DATE, 'a149test1');
INSERT INTO public.despesas (id, empresa_id, descricao, valor, status, data_pagamento, import_line_hash, deleted_at)
VALUES ('a1490000-0000-0000-0000-00000000d004', 'a1490000-0000-0000-0000-0000000000a1', 'Importação excluída', 10, 'Pago', CURRENT_DATE, 'a149test2', now());

SELECT is((SELECT (dados->>'valor')::numeric FROM public.agente_pendencias_detectar('a1490000-0000-0000-0000-0000000000a1') WHERE tipo='caixa_registrado_em_risco'), 150::numeric, 'déficit considera somente títulos da conta no horizonte');
SELECT is((SELECT count(*)::int FROM public.agente_pendencias_detectar('a1490000-0000-0000-0000-0000000000a1') WHERE empresa_id <> 'a1490000-0000-0000-0000-0000000000a1'), 0, 'não retorna outra empresa');
SELECT is((SELECT count(*)::int FROM public.agente_pendencias_detectar('a1490000-0000-0000-0000-0000000000a1') WHERE tipo='receita_importada_sem_categoria'), 1, 'importação sem categoria pede revisão');
SELECT is((SELECT count(*)::int FROM public.agente_pendencias_detectar('a1490000-0000-0000-0000-0000000000a1') WHERE tipo='despesa_importada_sem_categoria'), 0, 'importações excluídas não aparecem');
SELECT public.agente_pendencias_varrer('a1490000-0000-0000-0000-0000000000a1');
SELECT public.agente_pendencias_varrer('a1490000-0000-0000-0000-0000000000a1');
SELECT is((SELECT count(*)::int FROM public.agente_pendencias WHERE empresa_id='a1490000-0000-0000-0000-0000000000a1' AND tipo='caixa_registrado_em_risco'), 1, 'varredura idempotente');
UPDATE public.despesas SET data_vencimento=CURRENT_DATE+15 WHERE id='a1490000-0000-0000-0000-00000000d001';
SELECT public.agente_pendencias_varrer('a1490000-0000-0000-0000-0000000000a1');
SELECT is((SELECT status FROM public.agente_pendencias WHERE empresa_id='a1490000-0000-0000-0000-0000000000a1' AND tipo='caixa_registrado_em_risco'), 'resolvida', 'fecha automaticamente quando risco some');
UPDATE public.receitas SET deleted_at=now() WHERE id='a1490000-0000-0000-0000-00000000e003';
SELECT public.agente_pendencias_varrer('a1490000-0000-0000-0000-0000000000a1');
SELECT is((SELECT status FROM public.agente_pendencias WHERE empresa_id='a1490000-0000-0000-0000-0000000000a1' AND tipo='receita_importada_sem_categoria'), 'resolvida', 'fecha quando lançamento deixa de existir');
SELECT ok(NOT has_function_privilege('authenticated','public.agente_pendencias_detectar(uuid)','EXECUTE'), 'usuário comum não executa detector privilegiado');
SELECT ok(has_function_privilege('service_role','public.agente_pendencias_detectar(uuid)','EXECUTE'), 'cron conserva acesso');
SELECT * FROM finish();
ROLLBACK;
