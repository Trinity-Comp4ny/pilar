-- pgTAP: serviços dos agentes e confirmação técnica (SPEC 177).
-- Cobre: só administrador pausa; pausa trava execução nova sem apagar o preparado; no máximo um
-- pedido por pessoa por dia e um aberto por disciplina; resposta leva ao status com autoria;
-- arquivo novo não muda status; previsão só vira data quando aplicada; isolamento entre empresas.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(34);

CREATE FUNCTION pg_temp.como(p_id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a1770000-0000-0000-0000-0000000000a1', 'Empresa A 177', NULL, true, '{"projetos": true, "financeiro": true}'),
  ('a1770000-0000-0000-0000-0000000000b1', 'Empresa B 177', NULL, true, '{"projetos": true, "financeiro": true}');

SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role, email_confirmed_at) VALUES
  ('a1770000-0000-0000-0000-000000000001', 'admin@a177.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1770000-0000-0000-0000-000000000002', 'rafael@a177.test', '{}', 'authenticated', 'authenticated', now()),
  ('a1770000-0000-0000-0000-000000000003', 'admin@b177.test', '{}', 'authenticated', 'authenticated', now());
SET LOCAL session_replication_role = 'origin';
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('a1770000-0000-0000-0000-000000000001', 'a1770000-0000-0000-0000-0000000000a1', 'Dev', 'Local', 'admin@a177.test', 'admin', true),
  ('a1770000-0000-0000-0000-000000000002', 'a1770000-0000-0000-0000-0000000000a1', 'Rafael', 'Mendes', 'rafael@a177.test', 'colaborador', true),
  ('a1770000-0000-0000-0000-000000000003', 'a1770000-0000-0000-0000-0000000000b1', 'Outra', 'Empresa', 'admin@b177.test', 'admin', true)
ON CONFLICT (id) DO UPDATE SET empresa_id = EXCLUDED.empresa_id, role = EXCLUDED.role,
  first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name;

SELECT pg_temp.como('a1770000-0000-0000-0000-000000000001');
INSERT INTO public.pessoas (id, empresa_id, nome, primeiro_nome, sobrenome, email, profile_id) VALUES
  ('a1770000-0000-0000-0000-00000000e001', 'a1770000-0000-0000-0000-0000000000a1', 'Rafael Mendes', 'Rafael', 'Mendes', 'rafael@a177.test', 'a1770000-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;
INSERT INTO public.projetos (id, empresa_id, nome, status, data_previsao, valor_contrato) VALUES
  ('a1770000-0000-0000-0000-00000000f001', 'a1770000-0000-0000-0000-0000000000a1', 'Horizonte', 'Em andamento', current_date + 60, 1000);
INSERT INTO public.projeto_disciplinas (id, projeto_id, nome, status, data_fim, updated_at) VALUES
  ('a1770000-0000-0000-0000-00000000d001', 'a1770000-0000-0000-0000-00000000f001', 'Elétrico', 'Em Andamento', current_date + 2, now() - interval '20 days'),
  ('a1770000-0000-0000-0000-00000000d002', 'a1770000-0000-0000-0000-00000000f001', 'Estrutural', 'Em Andamento', current_date + 30, now() - interval '20 days'),
  ('a1770000-0000-0000-0000-00000000d003', 'a1770000-0000-0000-0000-00000000f001', 'Hidráulico', 'Em Andamento', current_date + 30, now());
INSERT INTO public.projeto_disciplina_responsaveis (projeto_disciplina_id, pessoa_id)
SELECT d.id, pe.id FROM public.projeto_disciplinas d, public.pessoas pe
WHERE d.projeto_id = 'a1770000-0000-0000-0000-00000000f001' AND pe.profile_id = 'a1770000-0000-0000-0000-000000000002'
  AND d.nome <> 'Hidráulico';

-- Serviço nasce desligado e só o administrador liga.
SELECT is(public.confirmacao_tecnica_gerar('a1770000-0000-0000-0000-0000000000a1'), 0, 'desligado não pergunta a ninguém');
SELECT set_config('role', 'authenticated', true);
SELECT pg_temp.como('a1770000-0000-0000-0000-000000000002');
SELECT throws_ok($$SELECT public.agente_servico_definir('confirmacao_tecnica', true)$$, '42501', NULL, 'colaborador não liga serviço');
SELECT throws_ok($$INSERT INTO public.agente_servicos (empresa_id, servico, ativo) VALUES ('a1770000-0000-0000-0000-0000000000a1','cobranca',false)$$,
  '42501', NULL, 'ninguém escreve direto na tabela');
SELECT pg_temp.como('a1770000-0000-0000-0000-000000000001');
SELECT lives_ok($$SELECT public.agente_servico_definir('confirmacao_tecnica', true)$$, 'administrador liga');
SELECT throws_ok($$SELECT public.agente_servico_definir('mover_dinheiro', true)$$, '23514', NULL, 'serviço fora da lista é recusado');
SELECT is((SELECT ativo FROM public.agentes_servicos() WHERE servico = 'confirmacao_tecnica'), true, 'a central mostra ligado');
SELECT is((SELECT alterado_por FROM public.agentes_servicos() WHERE servico = 'confirmacao_tecnica'), 'Dev Local', 'e quem ligou');

-- Geração.
SELECT set_config('role', 'postgres', true);
SELECT is(public.confirmacao_tecnica_gerar('a1770000-0000-0000-0000-0000000000a1'), 1, 'um pedido por pessoa por dia, mesmo com duas disciplinas');
SELECT is((SELECT motivo FROM public.disciplina_confirmacoes WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d001'), 'prazo', 'a de prazo mais perto vem primeiro');
SELECT is(public.confirmacao_tecnica_gerar('a1770000-0000-0000-0000-0000000000a1'), 0, 'rodar de novo no mesmo dia não repete');
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE tipo = 'confirmacao_tecnica' AND destinatario_id = 'a1770000-0000-0000-0000-000000000002'), 1, 'avisa o responsável uma vez');

-- Resposta.
SELECT set_config('role', 'authenticated', true);
SELECT pg_temp.como('a1770000-0000-0000-0000-000000000002');
SELECT throws_ok($$SELECT public.disciplina_confirmar('a1770000-0000-0000-0000-00000000d001', 'bloqueada')$$, '22023', NULL, 'bloqueio exige o motivo');
SELECT lives_ok($$SELECT public.disciplina_confirmar('a1770000-0000-0000-0000-00000000d001', 'em_revisao', current_date + 9)$$, 'responsável responde');
SELECT results_eq($$SELECT resposta, confirmado_por, pedido_id IS NULL, sem_confirmacao, previsao_aplicada
  FROM public.disciplinas_evidencias('a1770000-0000-0000-0000-00000000f001') WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d001'$$,
  $$VALUES ('em_revisao', 'Rafael Mendes', true, false, false)$$, 'a evidência mostra resposta, autor e pedido fechado');
SELECT is((SELECT data_fim FROM public.projeto_disciplinas WHERE id = 'a1770000-0000-0000-0000-00000000d001'), current_date + 2, 'previsão informada não muda o cronograma');
SELECT public.disciplina_previsao_aplicar((SELECT id FROM public.disciplina_confirmacoes WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d001'));
SELECT is((SELECT data_fim FROM public.projeto_disciplinas WHERE id = 'a1770000-0000-0000-0000-00000000d001'), current_date + 9, 'aplicar leva a data para o cronograma');
SELECT is((SELECT data_previsao FROM public.projetos WHERE id = 'a1770000-0000-0000-0000-00000000f001'), current_date + 60, 'o prazo do contrato fica como estava');
SELECT is((SELECT sem_confirmacao FROM public.disciplinas_evidencias() WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d002'), true, 'vinte dias sem resposta: sem confirmação');

SELECT lives_ok($$SELECT public.disciplina_confirmar('a1770000-0000-0000-0000-00000000d002', 'bloqueada', NULL, 'Falta a planta do cliente')$$, 'registra bloqueio sem pedido');
SELECT is((SELECT status FROM public.projeto_disciplinas WHERE id = 'a1770000-0000-0000-0000-00000000d002'), 'Pausada', 'bloqueio pausa a disciplina');
SELECT is((SELECT count(*)::int FROM public.disciplina_confirmacoes WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d002'), 1, 'a resposta grava uma linha só');

UPDATE public.projeto_disciplinas SET status = 'Concluído' WHERE id = 'a1770000-0000-0000-0000-00000000d003';
SELECT results_eq($$SELECT origem, resposta, respondido_por FROM public.disciplina_confirmacoes WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d003'$$,
  $$VALUES ('edicao', 'concluida', 'a1770000-0000-0000-0000-000000000002'::uuid)$$, 'status trocado na tela também tem autor');

-- Histórico e isolamento.
SELECT is((SELECT count(*)::int FROM public.agentes_historico() WHERE servico = 'confirmacao_tecnica'), 3, 'histórico: um pedido e duas respostas');
SELECT is((SELECT count(*)::int FROM public.agentes_historico(p_limite => 1, p_servico => 'confirmacao_tecnica')), 3,
  'a página não corta o que aconteceu no mesmo instante');
SELECT pg_temp.como('a1770000-0000-0000-0000-000000000003');
SELECT is((SELECT count(*)::int FROM public.agentes_historico()) + (SELECT count(*)::int FROM public.disciplinas_evidencias())
  + (SELECT count(*)::int FROM public.disciplina_confirmacoes), 0, 'outra empresa não vê nada');
SELECT throws_ok($$SELECT public.disciplina_confirmar('a1770000-0000-0000-0000-00000000d001', 'concluida')$$, '42501', NULL, 'outra empresa não responde');

-- Pausa: não gera e não fecha o que já existe.
SELECT set_config('role', 'postgres', true);
SELECT pg_temp.como('a1770000-0000-0000-0000-000000000001');
INSERT INTO public.receitas (id, empresa_id, descricao, valor, data_vencimento, status) VALUES
  ('a1770000-0000-0000-0000-00000000c001', 'a1770000-0000-0000-0000-0000000000a1', 'Parcela', 100, current_date - 5, 'Pendente');
SELECT public.agente_pendencias_varrer('a1770000-0000-0000-0000-0000000000a1');
SELECT public.agente_servico_definir('acompanhamento', false);
UPDATE public.receitas SET deleted_at = now() WHERE id = 'a1770000-0000-0000-0000-00000000c001';
SELECT public.agente_pendencias_varrer('a1770000-0000-0000-0000-0000000000a1');
SELECT is((SELECT status FROM public.agente_pendencias WHERE referencia_id = 'a1770000-0000-0000-0000-00000000c001'), 'aberta', 'pausado: o preparado fica como estava');
SELECT public.agente_servico_definir('acompanhamento', true);
SELECT public.agente_pendencias_varrer('a1770000-0000-0000-0000-0000000000a1');
SELECT is((SELECT status FROM public.agente_pendencias WHERE referencia_id = 'a1770000-0000-0000-0000-00000000c001'), 'resolvida', 'retomado: volta a acompanhar');

-- Responsável sem acesso: a pergunta vai para os administradores, e a previsão pode ser recusada.
INSERT INTO public.projeto_disciplinas (id, projeto_id, nome, status, data_fim, updated_at) VALUES
  ('a1770000-0000-0000-0000-00000000d004', 'a1770000-0000-0000-0000-00000000f001', 'Incêndio', 'Em Andamento', current_date + 2, now() - interval '20 days');
SELECT is(public.confirmacao_tecnica_gerar('a1770000-0000-0000-0000-0000000000a1'), 1, 'sem responsável com acesso também é perguntada');
SELECT is((SELECT pedido_a FROM public.disciplina_confirmacoes WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d004'), NULL::uuid, 'o pedido fica com os administradores');
SELECT is((SELECT count(*)::int FROM public.notificacoes WHERE referencia_tipo = 'confirmacao_sem_acesso' AND destinatario_id = 'a1770000-0000-0000-0000-000000000001'), 1, 'o administrador recebe um resumo');
SELECT set_config('role', 'authenticated', true);
SELECT public.disciplina_confirmar('a1770000-0000-0000-0000-00000000d004', 'em_andamento', current_date + 20);
SELECT lives_ok($$SELECT public.disciplina_previsao_recusar((SELECT id FROM public.disciplina_confirmacoes WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d004'))$$, 'manter o prazo');
SELECT results_eq($$SELECT previsao, resposta FROM public.disciplinas_evidencias() WHERE disciplina_id = 'a1770000-0000-0000-0000-00000000d004'$$,
  $$VALUES (NULL::date, 'em_andamento')$$, 'a previsão recusada some, a resposta fica');
SELECT pg_temp.como('a1770000-0000-0000-0000-000000000003');
SELECT throws_ok($$SELECT public.disciplina_previsao_recusar(gen_random_uuid())$$, '42501', NULL, 'previsão alheia não é recusada');

SELECT * FROM finish();
ROLLBACK;
