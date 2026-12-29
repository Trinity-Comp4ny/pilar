-- Agentes comercial e de obras: regras novas na fila de acompanhamento. Só aviso na fila, nada é
-- enviado a ninguém. Seguem o serviço "acompanhamento", e o que a pessoa dispensa fica dispensado.
--
-- Já existiam e não se repetem aqui: lead com previsão vencida, retorno de proposta, obra atrasada.
DO $fila$
DECLARE
  v_def text := pg_get_functiondef('public.agente_pendencias_detectar(uuid)'::regprocedure);
  v_de  text := $x$
  )
  SELECT DISTINCT ON (a.empresa_id, a.tipo || ':' || a.ref_id::text)$x$;
  v_novo text := $x$

    UNION ALL
    SELECT l.empresa_id, 'lead_followup_vencido', 'comercial', 'high',
      l.id, 'lead', NULL::uuid,
      'Próximo passo vencido: ' || l.nome,
      COALESCE(NULLIF(btrim(l.proximo_passo), ''), 'Próximo passo') || ' era para '
        || to_char(l.proximo_passo_em, 'DD/MM/YYYY'),
      jsonb_build_object('lead_nome', l.nome, 'proximo_passo_em', l.proximo_passo_em, 'dias_atraso', h.d - l.proximo_passo_em::date),
      '/gestao/leads', NULL, l.proximo_passo_em::date
    FROM public.leads l
    CROSS JOIN hoje h
    WHERE l.deleted_at IS NULL AND COALESCE(l.status, '') NOT IN ('Ganho', 'Perdido')
      AND l.proximo_passo_em::date < h.d
      AND (p_empresa IS NULL OR l.empresa_id = p_empresa)

    UNION ALL
    SELECT l.empresa_id, 'lead_sem_responsavel', 'comercial', 'low',
      l.id, 'lead', NULL::uuid,
      'Lead sem responsável: ' || l.nome,
      'Entrou em ' || to_char(l.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') || ' e ninguém assumiu',
      jsonb_build_object('lead_nome', l.nome),
      '/gestao/leads', NULL, NULL::date
    FROM public.leads l
    CROSS JOIN hoje h
    WHERE l.deleted_at IS NULL AND COALESCE(l.status, '') NOT IN ('Ganho', 'Perdido')
      AND l.responsavel_id IS NULL AND l.created_at::date <= h.d - 2
      AND (p_empresa IS NULL OR l.empresa_id = p_empresa)

    UNION ALL
    SELECT l.empresa_id, 'lead_parado', 'comercial', 'medium',
      l.id, 'lead', NULL::uuid,
      'Lead parado: ' || l.nome,
      'Sem registro há ' || (h.d - u.em) || ' dias e sem próximo passo marcado',
      jsonb_build_object('lead_nome', l.nome, 'dias_parado', h.d - u.em),
      '/gestao/leads', NULL, NULL::date
    FROM public.leads l
    CROSS JOIN hoje h
    CROSS JOIN LATERAL (
      SELECT GREATEST(l.created_at, l.updated_at,
        (SELECT max(a.ocorrido_em) FROM public.lead_atividades a WHERE a.lead_id = l.id))::date AS em
    ) u
    WHERE l.deleted_at IS NULL AND COALESCE(l.status, '') NOT IN ('Ganho', 'Perdido')
      AND l.proximo_passo_em IS NULL AND u.em <= h.d - 7
      AND (p_empresa IS NULL OR l.empresa_id = p_empresa)

    -- Só cobra o diário de quem já usa o diário naquela obra.
    UNION ALL
    SELECT o.empresa_id, 'obra_sem_diario', 'obra', 'medium',
      o.id, 'obra', o.projeto_id,
      'Obra sem diário: ' || o.nome,
      'Último registro em ' || to_char(u.data, 'DD/MM/YYYY'),
      jsonb_build_object('obra_nome', o.nome, 'ultimo_diario', u.data, 'dias_sem_diario', h.d - u.data),
      '/obras/' || o.id, NULL, NULL::date
    FROM public.obras o
    CROSS JOIN hoje h
    JOIN LATERAL (SELECT max(r.data) AS data FROM public.obra_rdo r WHERE r.obra_id = o.id) u ON u.data IS NOT NULL
    WHERE o.deleted_at IS NULL AND o.status = 'em_andamento' AND u.data < h.d - 3
      AND (p_empresa IS NULL OR o.empresa_id = p_empresa)

    UNION ALL
    SELECT o.empresa_id, 'obra_impedimento', 'obra', 'high',
      o.id, 'obra', o.projeto_id,
      'Impedimento na obra: ' || o.nome,
      i.descricao || ' (' || to_char(r.data, 'DD/MM/YYYY') || ')',
      jsonb_build_object('obra_nome', o.nome, 'tipo_impedimento', i.tipo, 'data', r.data),
      '/obras/' || o.id, NULL, r.data
    FROM public.obra_rdo_impedimento i
    JOIN public.obra_rdo r ON r.id = i.rdo_id
    JOIN public.obras o ON o.id = r.obra_id
    CROSS JOIN hoje h
    WHERE o.deleted_at IS NULL AND o.status IN ('em_andamento', 'paralisada') AND r.data >= h.d - 3
      AND (p_empresa IS NULL OR o.empresa_id = p_empresa)

    UNION ALL
    SELECT c.empresa_id, 'cotacao_prazo', 'obra', CASE WHEN c.prazo_necessidade < h.d THEN 'high' ELSE 'medium' END,
      c.id, 'obra_cotacao', o.projeto_id,
      'Cotação sem decisão: ' || c.descricao,
      'Necessário até ' || to_char(c.prazo_necessidade, 'DD/MM/YYYY') || ' · ' || o.nome,
      jsonb_build_object('obra_nome', o.nome, 'prazo_necessidade', c.prazo_necessidade),
      '/obras/' || o.id, NULL, c.prazo_necessidade
    FROM public.obra_cotacao c
    JOIN public.obras o ON o.id = c.obra_id AND o.deleted_at IS NULL
    CROSS JOIN hoje h
    WHERE c.deleted_at IS NULL AND c.status = 'aberta' AND c.prazo_necessidade <= h.d + 3
      AND (p_empresa IS NULL OR c.empresa_id = p_empresa)$x$;
BEGIN
  IF (length(v_def) - length(replace(v_def, v_de, ''))) / length(v_de) <> 1 THEN
    RAISE EXCEPTION 'agentes: não achei o fim da lista de regras em agente_pendencias_detectar';
  END IF;
  EXECUTE replace(v_def, v_de, v_novo || v_de);
END;
$fila$;
