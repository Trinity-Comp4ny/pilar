-- pgTAP: regras dos agentes comercial e de obras na fila de acompanhamento.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(8);

SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('a9e00000-0000-4000-8000-000000000001', 'Agentes A', NULL, true, '{"leads": true, "obras": true}');
INSERT INTO public.leads (id, empresa_id, nome, status, proximo_passo, proximo_passo_em, created_at, updated_at) VALUES
  ('a9e00000-0000-4000-8000-000000000011', 'a9e00000-0000-4000-8000-000000000001', 'Atrasado', 'Novo', 'Ligar', current_date - 1, now(), now()),
  ('a9e00000-0000-4000-8000-000000000012', 'a9e00000-0000-4000-8000-000000000001', 'Parado', 'Novo', NULL, NULL, now() - interval '30 days', now() - interval '30 days'),
  ('a9e00000-0000-4000-8000-000000000013', 'a9e00000-0000-4000-8000-000000000001', 'Ganho', 'Ganho', NULL, NULL, now() - interval '30 days', now() - interval '30 days');
INSERT INTO public.projetos (id, empresa_id, nome) VALUES
  ('a9e00000-0000-4000-8000-000000000021', 'a9e00000-0000-4000-8000-000000000001', 'Casa');
INSERT INTO public.obras (id, empresa_id, projeto_id, nome, status, created_by) VALUES
  ('a9e00000-0000-4000-8000-000000000031', 'a9e00000-0000-4000-8000-000000000001', 'a9e00000-0000-4000-8000-000000000021', 'Obra', 'em_andamento', 'a9e00000-0000-4000-8000-000000000099');
INSERT INTO public.obra_rdo (id, empresa_id, obra_id, data, created_by) VALUES
  ('a9e00000-0000-4000-8000-000000000041', 'a9e00000-0000-4000-8000-000000000001', 'a9e00000-0000-4000-8000-000000000031', current_date - 10, 'a9e00000-0000-4000-8000-000000000099');
INSERT INTO public.obra_cotacao (id, empresa_id, obra_id, descricao, status, prazo_necessidade, created_by) VALUES
  ('a9e00000-0000-4000-8000-000000000051', 'a9e00000-0000-4000-8000-000000000001', 'a9e00000-0000-4000-8000-000000000031', 'Aço', 'aberta', current_date + 1, 'a9e00000-0000-4000-8000-000000000099');
SET LOCAL session_replication_role = 'origin';

CREATE FUNCTION pg_temp.tem(p_tipo text) RETURNS text[] LANGUAGE sql AS $$
  SELECT COALESCE(array_agg(titulo ORDER BY titulo), '{}') FROM public.agente_pendencias_detectar('a9e00000-0000-4000-8000-000000000001') WHERE tipo = p_tipo;
$$;

SELECT is(pg_temp.tem('lead_followup_vencido'), ARRAY['Próximo passo vencido: Atrasado'], 'próximo passo vencido');
SELECT is(pg_temp.tem('lead_parado'), ARRAY['Lead parado: Parado'], 'parado ignora o ganho e o que tem próximo passo');
SELECT is(pg_temp.tem('lead_sem_responsavel'), ARRAY['Lead sem responsável: Parado'], 'só depois de dois dias');
SELECT is(pg_temp.tem('obra_sem_diario'), ARRAY['Obra sem diário: Obra'], 'diário atrasado');
SELECT is(pg_temp.tem('cotacao_prazo'), ARRAY['Cotação sem decisão: Aço'], 'cotação perto do prazo');
SELECT is(pg_temp.tem('obra_impedimento'), '{}'::text[], 'sem impedimento, sem aviso');

SET LOCAL session_replication_role = 'replica';
INSERT INTO public.obra_rdo (id, empresa_id, obra_id, data, created_by) VALUES
  ('a9e00000-0000-4000-8000-000000000042', 'a9e00000-0000-4000-8000-000000000001', 'a9e00000-0000-4000-8000-000000000031', current_date, 'a9e00000-0000-4000-8000-000000000099');
INSERT INTO public.obra_rdo_impedimento (empresa_id, rdo_id, descricao, tipo) VALUES
  ('a9e00000-0000-4000-8000-000000000001', 'a9e00000-0000-4000-8000-000000000042', 'Sem cimento', 'falta_material');
SET LOCAL session_replication_role = 'origin';
SELECT is(pg_temp.tem('obra_impedimento'), ARRAY['Impedimento na obra: Obra'], 'impedimento recente avisa');
SELECT is(pg_temp.tem('obra_sem_diario'), '{}'::text[], 'com diário em dia, o aviso some');

SELECT * FROM finish();
ROLLBACK;
