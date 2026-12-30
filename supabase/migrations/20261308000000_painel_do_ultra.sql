-- SPEC 223: painel do Ultra (receita, clientes em risco e vendas).
--
-- ops_receita ganha o que o painel mostra: quanto entrou e saiu no período, a mensalidade de cada
-- cliente, o fim de cada mês (retrato diário do agente Receita), a prospecção e as contas do site.
-- Regra que muda, por decisão do dono: cliente com pagamento em atraso continua contando na
-- receita e nos pagantes até cancelar. A assinatura da função não muda.

CREATE OR REPLACE FUNCTION public.ops_receita(p_dias integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dias      integer := LEAST(GREATEST(COALESCE(p_dias, 30), 1), 365);
  v_desde     timestamptz := now() - make_interval(days => v_dias);
  v_anterior  timestamptz := now() - make_interval(days => v_dias * 2);
  v_hoje      date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_resultado jsonb;
BEGIN
  -- Ultra admin pela tela; service role pelo executor dos agentes (ops-agente-run).
  IF NOT (public.is_ultra_admin() OR auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Só ultra_admin pode ver a receita' USING ERRCODE = '42501';
  END IF;

  WITH emp AS (
    SELECT e.id, e.nome, e.created_at, e.owner_id
    FROM public.empresas e
    WHERE e.deleted_at IS NULL
      AND NOT e.interna
      AND NOT EXISTS (
        SELECT 1 FROM public.profiles pu WHERE pu.empresa_id = e.id AND pu.role = 'ultra_admin'
      )
  ),
  sub AS (
    SELECT DISTINCT ON (s.empresa_id) s.*
    FROM public.pilar_subscriptions s
    ORDER BY s.empresa_id, s.created_at DESC
  ),
  ativada AS (
    SELECT pr.empresa_id, min(pr.created_at) AS primeiro_projeto, count(*)::integer AS projetos
    FROM public.projetos pr
    WHERE pr.deleted_at IS NULL AND COALESCE(pr.exemplo, false) = false
    GROUP BY pr.empresa_id
  ),
  conversao AS (
    SELECT l.empresa_id, min(l.created_at) AS convertida_em
    FROM public.admin_audit_logs l
    WHERE l.action = 'trial_converted_active'
    GROUP BY l.empresa_id
  ),
  -- Quem já virou cliente, com a mensalidade pelo preço do plano (anual dividido por 12).
  -- Compra direta, sem teste, não passa pelo log de conversão: vale a data da assinatura.
  contrato AS (
    SELECT s.empresa_id, s.status, s.canceled_at,
           COALESCE(c.convertida_em, s.created_at) AS entrou_em,
           round(CASE WHEN s.billing_cycle = 'yearly' THEN COALESCE(pl.preco_anual, 0) / 12
                      ELSE COALESCE(pl.preco_mensal, 0) END, 2) AS valor
    FROM sub s
    JOIN emp e ON e.id = s.empresa_id
    LEFT JOIN conversao c ON c.empresa_id = s.empresa_id
    LEFT JOIN public.pilar_subscription_plans pl ON pl.id = s.plan_id
    WHERE s.status IN ('active', 'overdue', 'canceled') AND s.asaas_subscription_id IS NOT NULL
  ),
  origem AS (
    SELECT e.id AS empresa_id,
           COALESCE(NULLIF(u.raw_user_meta_data -> 'origem' ->> 'utm_source', ''), 'direto') AS fonte,
           COALESCE(NULLIF(u.raw_user_meta_data -> 'origem' ->> 'utm_campaign', ''), '(sem campanha)') AS campanha
    FROM emp e
    LEFT JOIN auth.users u ON u.id = e.owner_id
  ),
  -- Em atraso ainda é cliente: sai da receita quando cancela, não quando o boleto vence.
  pagantes AS (
    SELECT k.empresa_id, k.valor FROM contrato k WHERE k.status IN ('active', 'overdue')
  ),
  -- Prospecção do período: cada empresa conta uma vez, na data da primeira mensagem dela.
  prospec AS (
    SELECT p.lead_id,
           EXISTS (SELECT 1 FROM public.prospec_envios r
                   WHERE r.lead_id = p.lead_id
                     AND r.resultado IN ('respondeu', 'reuniao_marcada', 'sem_interesse')) AS respondeu,
           EXISTS (SELECT 1 FROM public.prospec_envios r
                   WHERE r.lead_id = p.lead_id AND r.resultado = 'reuniao_marcada') AS reuniao
    FROM (SELECT v.lead_id, min(v.created_at) AS primeira
          FROM public.prospec_envios v WHERE v.resultado = 'enviei' GROUP BY v.lead_id) p
    WHERE p.primeira >= v_desde
  ),
  -- Conta criada por quem chegou sozinho: fora as que o ultra admin abriu à mão.
  site AS (
    SELECT e.id
    FROM emp e
    WHERE e.created_at >= v_desde
      AND NOT EXISTS (SELECT 1 FROM public.admin_audit_logs l
                      WHERE l.empresa_id = e.id AND l.action = 'create_company')
  ),
  periodo AS (
    SELECT
      count(*) FILTER (WHERE e.created_at >= v_desde) AS cadastros,
      count(*) FILTER (WHERE e.created_at >= v_anterior AND e.created_at < v_desde) AS cadastros_ant,
      count(*) FILTER (WHERE e.created_at >= v_desde AND a.empresa_id IS NOT NULL) AS ativados,
      count(*) FILTER (WHERE e.created_at >= v_anterior AND e.created_at < v_desde AND a.empresa_id IS NOT NULL) AS ativados_ant
    FROM emp e
    LEFT JOIN ativada a ON a.empresa_id = e.id
  )
  SELECT jsonb_build_object(
    'dias', v_dias,
    'gerado_em', now(),
    'cadastros', p.cadastros,
    'cadastros_anterior', p.cadastros_ant,
    'ativados', p.ativados,
    'ativados_anterior', p.ativados_ant,
    'novos_pagantes', (SELECT count(*) FROM contrato k WHERE k.entrou_em >= v_desde),
    'novos_pagantes_anterior', (SELECT count(*) FROM contrato k
                                 WHERE k.entrou_em >= v_anterior AND k.entrou_em < v_desde),
    'pagantes', (SELECT count(*) FROM pagantes),
    'mrr', (SELECT COALESCE(sum(pg.valor), 0) FROM pagantes pg),
    'entrou_valor', (SELECT COALESCE(sum(k.valor), 0) FROM contrato k WHERE k.entrou_em >= v_desde),
    'saiu', (SELECT count(*) FROM contrato k WHERE k.status = 'canceled' AND k.canceled_at >= v_desde),
    'saiu_valor', (SELECT COALESCE(sum(k.valor), 0) FROM contrato k
                   WHERE k.status = 'canceled' AND k.canceled_at >= v_desde),
    'mensalidades', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('empresa_id', pg.empresa_id, 'valor', pg.valor)) FROM pagantes pg
    ), '[]'::jsonb),
    -- Último retrato de cada um dos 5 meses fechados. Mês sem retrato sai null: a tela mostra a falta.
    'historico', (
      SELECT jsonb_agg(jsonb_build_object('mes', to_char(m.ini, 'YYYY-MM'), 'mrr', (
               SELECT d.valor FROM public.ops_metricas_diarias d
               WHERE d.fonte = 'pilar' AND d.chave = 'receita.mrr' AND d.dimensao = ''
                 AND d.data >= m.ini AND d.data < (m.ini + interval '1 month')
               ORDER BY d.data DESC LIMIT 1
             )) ORDER BY m.ini)
      FROM generate_series(date_trunc('month', v_hoje::timestamp) - interval '5 months',
                           date_trunc('month', v_hoje::timestamp) - interval '1 month',
                           interval '1 month') AS m(ini)
    ),
    'prospeccao', (SELECT jsonb_build_object('empresas', count(*),
                                             'respostas', count(*) FILTER (WHERE x.respondeu),
                                             'reunioes', count(*) FILTER (WHERE x.reuniao)) FROM prospec x),
    'site', (SELECT jsonb_build_object('contas', count(*),
                                       'ativadas', count(a.empresa_id),
                                       'pagantes', count(pg.empresa_id))
             FROM site w
             LEFT JOIN ativada a ON a.empresa_id = w.id
             LEFT JOIN pagantes pg ON pg.empresa_id = w.id),
    'em_teste', (SELECT count(*) FROM sub s JOIN emp e ON e.id = s.empresa_id WHERE s.status = 'trialing'),
    'testes_vencendo', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'empresa_id', e.id, 'empresa_nome', e.nome, 'vence_em', s.trial_ends_at,
               'projetos', COALESCE(a.projetos, 0), 'contato_nome', own.nome, 'contato_telefone', own.contato
             ) ORDER BY s.trial_ends_at)
      FROM sub s
      JOIN emp e ON e.id = s.empresa_id
      LEFT JOIN ativada a ON a.empresa_id = e.id
      LEFT JOIN public.profiles own ON own.id = e.owner_id
      WHERE s.status = 'trialing' AND s.trial_ends_at BETWEEN now() AND now() + interval '48 hours'
    ), '[]'::jsonb),
    'em_atraso', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'empresa_id', e.id, 'empresa_nome', e.nome, 'desde', s.updated_at,
               'contato_nome', own.nome, 'contato_telefone', own.contato
             ) ORDER BY s.updated_at)
      FROM sub s
      JOIN emp e ON e.id = s.empresa_id
      LEFT JOIN public.profiles own ON own.id = e.owner_id
      WHERE s.status = 'overdue'
    ), '[]'::jsonb),
    'checkout_pendente', (
      SELECT count(*) FROM public.pilar_pending_signups ps
      WHERE ps.created_at >= v_desde AND ps.paid_at IS NULL
    ),
    'por_origem', COALESCE((
      SELECT jsonb_agg(linha ORDER BY (linha ->> 'cadastros')::integer DESC)
      FROM (
        SELECT jsonb_build_object(
                 'fonte', o.fonte, 'campanha', o.campanha,
                 'cadastros', count(*),
                 'ativados', count(a.empresa_id),
                 'pagantes', count(pg.empresa_id)
               ) AS linha
        FROM emp e
        JOIN origem o ON o.empresa_id = e.id
        LEFT JOIN ativada a ON a.empresa_id = e.id
        LEFT JOIN pagantes pg ON pg.empresa_id = e.id
        WHERE e.created_at >= v_desde
        GROUP BY o.fonte, o.campanha
      ) t
    ), '[]'::jsonb)
  )
  INTO v_resultado
  FROM periodo p;

  RETURN v_resultado;
END;
$$;

COMMENT ON FUNCTION public.ops_receita(integer) IS
  'SPEC 126/129/223: receita, entradas e saídas, funil, prospecção e pendências de cobrança. Em atraso conta como cliente até cancelar. Fora empresa interna. Ultra admin ou service role.';
