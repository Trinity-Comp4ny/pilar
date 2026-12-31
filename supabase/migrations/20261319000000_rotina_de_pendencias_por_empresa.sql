-- A rotina diária de pendências rodava todas as empresas num bloco só: um erro desfazia a rodada
-- inteira, inclusive os rascunhos de cobrança. Agora cada empresa roda no próprio bloco, e uma linha
-- antiga apontando projeto de outra empresa fica de fora em vez de ser recusada pela trava.

DO $filtro$
DECLARE
  v_def  text := pg_get_functiondef('public.agente_pendencias_varrer(uuid)'::regprocedure);
  v_de   text := $x$WHERE public.agente_servico_ativo(d.empresa_id, 'acompanhamento')$x$;
  v_para text := $x$WHERE public.agente_servico_ativo(d.empresa_id, 'acompanhamento')
    AND (d.projeto_id IS NULL OR EXISTS (
      SELECT 1 FROM public.projetos pj WHERE pj.id = d.projeto_id AND pj.empresa_id = d.empresa_id))$x$;
BEGIN
  IF position(v_de IN v_def) = 0 THEN
    RAISE EXCEPTION 'agente_pendencias_varrer mudou: filtro de serviço ativo não encontrado';
  END IF;
  EXECUTE replace(v_def, v_de, v_para);
END;
$filtro$;

CREATE OR REPLACE FUNCTION public.agente_pendencias_varrer_cron()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid;
  v_parcial jsonb;
  v_total   jsonb := '{"achadas": 0, "fechadas": 0, "reabertas": 0, "rascunhos_de_cobranca": 0}';
  v_falhas  integer := 0;
  v_erro    text;
BEGIN
  FOR v_empresa IN SELECT id FROM public.empresas ORDER BY id LOOP
    BEGIN
      v_parcial := public.agente_pendencias_varrer(v_empresa);
      SELECT jsonb_object_agg(t.key, t.value::int + COALESCE((v_parcial ->> t.key)::int, 0))
        INTO v_total
        FROM jsonb_each_text(v_total) t;
    EXCEPTION WHEN OTHERS THEN
      v_falhas := v_falhas + 1;
      v_erro := COALESCE(v_erro, SQLERRM);
      RAISE WARNING 'agente_pendencias_varrer_cron falhou na empresa %: %', v_empresa, SQLERRM;
    END;
  END LOOP;

  PERFORM public.registrar_heartbeat_agente(
    'acompanhamento_cron',
    CASE WHEN v_falhas = 0 THEN 'ok' ELSE 'failed' END,
    CASE WHEN v_falhas = 0 THEN v_total
         ELSE v_total || jsonb_build_object('error', v_erro, 'empresas_com_falha', v_falhas) END);
END;
$$;

REVOKE ALL ON FUNCTION public.agente_pendencias_varrer_cron() FROM PUBLIC, anon, authenticated;
