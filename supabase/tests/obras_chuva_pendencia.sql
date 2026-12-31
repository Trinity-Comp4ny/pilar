-- pgTAP: pendência de chuva das obras (SPEC 226, migration 20261317000000).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(18);

SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('c1a00000-0000-4000-8000-000000000001', 'Chuva A', NULL, true, '{"obras": true}');
INSERT INTO public.obras (id, empresa_id, nome, status, latitude, longitude, created_by) VALUES
  ('c1a00000-0000-4000-8000-000000000031', 'c1a00000-0000-4000-8000-000000000001', 'Casa', 'em_andamento', -28.67, -50.43, 'c1a00000-0000-4000-8000-000000000099');
INSERT INTO public.tarefas (numero, id, empresa_id, obra_id, titulo, status, sensivel_clima, data_inicio, prazo) VALUES
  (1, 'c1a00000-0000-4000-8000-000000000041', 'c1a00000-0000-4000-8000-000000000001', 'c1a00000-0000-4000-8000-000000000031', 'Laje', 'a_fazer', 'concretagem', current_date + 1, current_date + 3),
  (2, 'c1a00000-0000-4000-8000-000000000042', 'c1a00000-0000-4000-8000-000000000001', 'c1a00000-0000-4000-8000-000000000031', 'Viga', 'a_fazer', 'icamento', current_date + 1, current_date + 3),
  (3, 'c1a00000-0000-4000-8000-000000000043', 'c1a00000-0000-4000-8000-000000000001', 'c1a00000-0000-4000-8000-000000000031', 'Elétrica', 'a_fazer', NULL, current_date + 1, current_date + 3),
  (4, 'c1a00000-0000-4000-8000-000000000044', 'c1a00000-0000-4000-8000-000000000001', 'c1a00000-0000-4000-8000-000000000031', 'Fachada', 'concluida', 'pintura_externa', current_date + 1, current_date + 3);
SET LOCAL session_replication_role = 'origin';

CREATE FUNCTION pg_temp.prever(p_dia int, p_modelos int, p_em timestamptz DEFAULT now()) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.obra_previsao_dia (obra_id, empresa_id, data, latitude, longitude, modelos_chuva, modelos_total, chuva_mm, previsto_em)
  VALUES ('c1a00000-0000-4000-8000-000000000031', 'c1a00000-0000-4000-8000-000000000001', current_date + p_dia, -28.67, -50.43, p_modelos, 4, 18, p_em)
  ON CONFLICT (obra_id, data) DO UPDATE SET modelos_chuva = EXCLUDED.modelos_chuva, previsto_em = EXCLUDED.previsto_em;
$$;
CREATE FUNCTION pg_temp.avisos() RETURNS text[] LANGUAGE sql AS $$
  SELECT COALESCE(array_agg(titulo || ' / ' || severidade || ' / D+' || (vence_em - current_date) ORDER BY titulo), '{}')
  FROM public.agente_pendencias_detectar('c1a00000-0000-4000-8000-000000000001') WHERE tipo LIKE 'clima_chuva_%';
$$;
CREATE FUNCTION pg_temp.fila() RETURNS text[] LANGUAGE sql AS $$
  SELECT COALESCE(array_agg(tipo || ':' || status ORDER BY tipo), '{}')
  FROM public.agente_pendencias WHERE empresa_id = 'c1a00000-0000-4000-8000-000000000001' AND tipo LIKE 'clima_chuva_%';
$$;

-- Quem lê a tabela
SELECT is((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.obra_previsao_dia'::regclass), true, 'RLS ligada');
SELECT is(
  has_table_privilege('anon', 'public.obra_previsao_dia', 'SELECT')
    OR has_table_privilege('authenticated', 'public.obra_previsao_dia', 'SELECT')
    OR has_table_privilege('authenticated', 'public.obra_previsao_dia', 'INSERT'),
  false, 'só o servidor lê e grava a previsão');
SELECT is(
  has_function_privilege('authenticated', 'public.clima_obras_disparar()', 'EXECUTE')
    OR has_function_privilege('anon', 'public.clima_obras_disparar()', 'EXECUTE'),
  false, 'usuário não dispara a rotina');

-- Regra
SELECT is(pg_temp.avisos(), '{}'::text[], 'sem previsão gravada, sem aviso');
SELECT pg_temp.prever(1, 1);
SELECT is(pg_temp.avisos(), '{}'::text[], 'um modelo sozinho não avisa');
SELECT pg_temp.prever(2, 2);
SELECT is(pg_temp.avisos(), ARRAY['Pode chover: Laje / medium / D+2'], 'dois modelos: acompanhe; só a tarefa sensível à chuva e aberta');
SELECT pg_temp.prever(3, 3);
SELECT is(pg_temp.avisos(), ARRAY['Chuva provável: Laje / high / D+3'], 'o dia provável passa na frente do possível');
SELECT is(
  (SELECT link FROM public.agente_pendencias_detectar('c1a00000-0000-4000-8000-000000000001') WHERE tipo = 'clima_chuva_provavel'),
  '/obras/c1a00000-0000-4000-8000-000000000031?tab=cronograma', 'leva ao cronograma da obra');

-- Fila: escalar reabre, dispensar vale por nível, previsão que muda fecha sozinha
SELECT pg_temp.prever(3, 0);
SELECT public.agente_pendencias_varrer('c1a00000-0000-4000-8000-000000000001');
UPDATE public.agente_pendencias SET status = 'dispensada' WHERE tipo = 'clima_chuva_possivel';
SELECT public.agente_pendencias_varrer('c1a00000-0000-4000-8000-000000000001');
SELECT is(pg_temp.fila(), ARRAY['clima_chuva_possivel:dispensada'], 'dispensada continua dispensada');
SELECT pg_temp.prever(3, 4);
SELECT public.agente_pendencias_varrer('c1a00000-0000-4000-8000-000000000001');
SELECT is(pg_temp.fila(), ARRAY['clima_chuva_possivel:resolvida', 'clima_chuva_provavel:aberta'], 'virou provável: avisa mesmo com a possível dispensada');
SELECT pg_temp.prever(2, 0);
SELECT pg_temp.prever(3, 0);
SELECT public.agente_pendencias_varrer('c1a00000-0000-4000-8000-000000000001');
SELECT is(pg_temp.fila(), ARRAY['clima_chuva_possivel:resolvida', 'clima_chuva_provavel:resolvida'], 'a previsão mudou: a pendência fecha sozinha');

-- O que não pode avisar
SELECT pg_temp.prever(5, 4);
SELECT is(pg_temp.avisos(), '{}'::text[], 'chuva fora da janela da tarefa não avisa');
UPDATE public.tarefas SET prazo = current_date + 20 WHERE id = 'c1a00000-0000-4000-8000-000000000041';
SELECT is(pg_temp.avisos(), ARRAY['Chuva provável: Laje / medium / D+5'], 'a mais de três dias não é urgente');
SELECT pg_temp.prever(5, 0);
SELECT pg_temp.prever(7, 4);
SELECT is(pg_temp.avisos(), '{}'::text[], 'depois de sete dias não avisa');
SELECT pg_temp.prever(2, 4, now() - interval '40 hours');
SELECT is(pg_temp.avisos(), '{}'::text[], 'previsão velha não vale');
SELECT pg_temp.prever(2, 4);
SELECT isnt(pg_temp.avisos(), '{}'::text[], 'previsão nova volta a avisar');
UPDATE public.obras SET latitude = -23.55, longitude = -46.63 WHERE id = 'c1a00000-0000-4000-8000-000000000031';
SELECT is(pg_temp.avisos(), '{}'::text[], 'a obra mudou de lugar: a previsão antiga não vale');
UPDATE public.obras SET latitude = -28.67, longitude = -50.43, status = 'concluida' WHERE id = 'c1a00000-0000-4000-8000-000000000031';
SELECT is(pg_temp.avisos(), '{}'::text[], 'obra concluída não avisa');

SELECT * FROM finish();
ROLLBACK;
