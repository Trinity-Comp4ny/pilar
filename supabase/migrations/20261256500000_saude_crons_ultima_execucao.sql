-- Saúde dos crons pela ÚLTIMA execução de cada tarefa (SPEC 105, requisito 3).
--
-- Antes, qualquer falha nas últimas 24 h deixava o componente degradado por 24 h. Em
-- 14/12/2026, 4 execuções não iniciaram a tempo ("job startup timeout"), as tarefas
-- voltaram em minutos, e o /health seguiu em 503 por um dia (496 alertas, PILAR-7F).
-- Agora ok/falhas contam tarefas, não execuções: tarefa que falhou e já rodou de novo
-- está ok; tarefa diária que falhou segue contando até a próxima execução com sucesso.
-- Só o bloco dos crons muda; o resto é igual a 20261018000000_sinais_de_saude.sql.

CREATE OR REPLACE FUNCTION public._ops_sinais_saude(
  p_janela interval DEFAULT interval '1 hour',
  p_janela_crons interval DEFAULT interval '24 hours'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_desde timestamptz := now() - p_janela;
  v_emails jsonb;
  v_pagamentos jsonb;
  v_ia jsonb;
  v_crons jsonb;
BEGIN
  -- Bounce e reclamação são problema do destinatário, não do envio: não contam.
  SELECT jsonb_build_object(
    'ok', count(*) FILTER (WHERE status IN ('enviado', 'entregue')),
    'falhas', count(*) FILTER (WHERE status = 'falhou'),
    'ultimo_ok', max(created_at) FILTER (WHERE status IN ('enviado', 'entregue')),
    'ultima_falha', max(created_at) FILTER (WHERE status = 'falhou')
  ) INTO v_emails
  FROM public.email_envios
  WHERE created_at >= v_desde;

  -- Webhook do checkout do Pilar (assinatura). O de cobrança de cliente
  -- (asaas_webhook_logs) não guarda erro; falha dele aparece no Sentry.
  SELECT jsonb_build_object(
    'ok', count(*) FILTER (WHERE error IS NULL AND processed IS TRUE),
    'falhas', count(*) FILTER (WHERE error IS NOT NULL),
    'ultimo_ok', max(created_at) FILTER (WHERE error IS NULL AND processed IS TRUE),
    'ultima_falha', max(created_at) FILTER (WHERE error IS NOT NULL)
  ) INTO v_pagamentos
  FROM public.pilar_checkout_webhook_logs
  WHERE created_at >= v_desde;

  -- Agentes (agent_runs) e tarefas assíncronas de IA (jobs) juntos: os dois falham
  -- pelo mesmo motivo quando o modelo cai.
  SELECT jsonb_build_object(
    'ok', sum(ok)::int,
    'falhas', sum(falhas)::int,
    'ultimo_ok', max(ultimo_ok),
    'ultima_falha', max(ultima_falha)
  ) INTO v_ia
  FROM (
    SELECT
      count(*) FILTER (WHERE status IN ('executed', 'approved', 'pending_review')) AS ok,
      count(*) FILTER (WHERE status = 'failed') AS falhas,
      max(updated_at) FILTER (WHERE status IN ('executed', 'approved', 'pending_review')) AS ultimo_ok,
      max(updated_at) FILTER (WHERE status = 'failed') AS ultima_falha
    FROM public.agent_runs
    WHERE updated_at >= v_desde
    UNION ALL
    SELECT
      count(*) FILTER (WHERE status = 'completed'),
      count(*) FILTER (WHERE status = 'failed'),
      max(updated_at) FILTER (WHERE status = 'completed'),
      max(updated_at) FILTER (WHERE status = 'failed')
    FROM public.jobs
    WHERE updated_at >= v_desde
  ) s;

  -- pg_cron só existe nos projetos hospedados; no banco local e no CI a tabela não
  -- existe e o componente volta como "sem dados". Conta tarefas pela última execução.
  IF to_regclass('cron.job_run_details') IS NOT NULL THEN
    EXECUTE $q$
      SELECT jsonb_build_object(
        'disponivel', true,
        'ok', count(*) FILTER (WHERE status = 'succeeded'),
        'falhas', count(*) FILTER (WHERE status = 'failed'),
        'ultimo_ok', max(end_time) FILTER (WHERE status = 'succeeded'),
        'ultima_falha', max(end_time) FILTER (WHERE status = 'failed')
      )
      FROM (
        SELECT DISTINCT ON (jobid) status, end_time
        FROM cron.job_run_details
        WHERE start_time >= now() - $1
          AND status IN ('succeeded', 'failed')
        ORDER BY jobid, start_time DESC
      ) ultima_execucao
    $q$ INTO v_crons USING p_janela_crons;
  ELSE
    v_crons := jsonb_build_object('disponivel', false, 'ok', 0, 'falhas', 0);
  END IF;

  RETURN jsonb_build_object(
    'emails', v_emails,
    'pagamentos', v_pagamentos,
    'ia', v_ia,
    'crons', v_crons
  );
END;
$$;

REVOKE ALL ON FUNCTION public._ops_sinais_saude(interval, interval) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._ops_sinais_saude(interval, interval) TO service_role;

COMMENT ON FUNCTION public._ops_sinais_saude(interval, interval) IS
  'Contagens de sucesso e falha por componente para o /health (SPEC 105). Só service_role.';
