-- SPEC 146: riscos de caixa registrado e importações sem categoria.
-- Reusa a varredura diária e a fila com RLS financeira; não cria pagamentos,
-- não consulta saldo bancário e não altera títulos. A projeção não inclui
-- cartão, faturas, transferências futuras nem títulos sem conta.
-- Inserção delimitada no detector existente, sem duplicar as demais regras.
DO $migration$
DECLARE
  v_def text := pg_get_functiondef('public.agente_pendencias_detectar(uuid)'::regprocedure);
  v_marker text := '    -- ── Comercial ─────────────────────────────────────────────────────────';
  v_regras text := $rules$
    -- ── Financeiro: pressão de caixa e qualidade da importação ──────────
    UNION ALL
    SELECT c.empresa_id, 'caixa_registrado_em_risco', 'financeiro', 'high',
      c.conta_id, 'conta', NULL::uuid,
      'Possível falta de caixa: ' || c.conta_nome,
      'Saldo registrado e títulos vinculados até ' || to_char(h.d + 7, 'DD/MM/YYYY')
        || ' indicam déficit, mesmo com os recebimentos previstos. Confira o extrato; cartão e títulos sem conta não entram.',
      jsonb_build_object('valor', -(c.saldo_atual + r.total - d.total),
        'saldo_registrado', c.saldo_atual, 'a_receber', r.total, 'a_pagar', d.total,
        'horizonte', h.d + 7),
      '/gestao/financeiro', NULL, h.d + 7
    FROM public.view_financas_resumo c
    CROSS JOIN hoje h
    CROSS JOIN LATERAL (
      SELECT COALESCE(sum(x.valor), 0) AS total FROM public.receitas x
      WHERE x.empresa_id = c.empresa_id AND x.conta_id = c.conta_id AND x.deleted_at IS NULL
        AND x.status IN ('Pendente', 'Atrasado') AND x.data_vencimento <= h.d + 7
    ) r
    CROSS JOIN LATERAL (
      SELECT COALESCE(sum(x.valor), 0) AS total FROM public.despesas x
      WHERE x.empresa_id = c.empresa_id AND x.conta_id = c.conta_id AND x.deleted_at IS NULL
        AND x.status IN ('Pendente', 'Atrasado') AND x.data_vencimento <= h.d + 7
        AND x.cartao_id IS NULL AND NOT COALESCE(x.is_fatura_payment, false)
    ) d
    WHERE (p_empresa IS NULL OR c.empresa_id = p_empresa)
      AND c.saldo_atual IS NOT NULL AND d.total > 0 AND c.saldo_atual + r.total - d.total < 0

    UNION ALL
    SELECT r.empresa_id, 'receita_importada_sem_categoria', 'financeiro', 'medium',
      r.id, 'receita', r.projeto_id,
      'Classificar receita importada: ' || r.descricao,
      'Recebimento importado nos últimos 30 dias ainda sem categoria. Revise para manter relatórios e DRE corretos.',
      jsonb_build_object('valor', r.valor, 'data', r.data_recebimento),
      '/gestao/financeiro?lancamento=' || r.id::text, NULL, NULL::date
    FROM public.receitas r
    CROSS JOIN hoje h
    WHERE r.deleted_at IS NULL AND r.status = 'Recebido' AND r.categoria_id IS NULL
      AND r.import_line_hash IS NOT NULL AND r.data_recebimento BETWEEN h.d - 30 AND h.d
      AND (p_empresa IS NULL OR r.empresa_id = p_empresa)

    UNION ALL
    SELECT d.empresa_id, 'despesa_importada_sem_categoria', 'financeiro', 'medium',
      d.id, 'despesa', d.projeto_id,
      'Classificar despesa importada: ' || d.descricao,
      'Pagamento importado nos últimos 30 dias ainda sem categoria. Revise para manter relatórios e DRE corretos.',
      jsonb_build_object('valor', d.valor, 'data', d.data_pagamento),
      '/gestao/financeiro?lancamento=' || d.id::text, NULL, NULL::date
    FROM public.despesas d
    CROSS JOIN hoje h
    WHERE d.deleted_at IS NULL AND d.status = 'Pago' AND d.categoria_id IS NULL
      AND d.import_line_hash IS NOT NULL AND d.data_pagamento BETWEEN h.d - 30 AND h.d
      AND NOT COALESCE(d.is_fatura_payment, false)
      AND (p_empresa IS NULL OR d.empresa_id = p_empresa)

$rules$;
BEGIN
  IF (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker) <> 1 THEN
    RAISE EXCEPTION 'Detector de pendências mudou: revisar integração das regras financeiras';
  END IF;
  EXECUTE replace(v_def, v_marker, v_regras || v_marker);
END;
$migration$;
