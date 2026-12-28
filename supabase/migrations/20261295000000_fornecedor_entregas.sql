-- SPEC 216: entrega prometida x entrega real por fornecedor.
--
-- As datas já existem: a previsão entra quando o pedido é confirmado com o fornecedor e a
-- chegada, em cada recebimento. Elas vivem no schema fechado pilar_compras, então a leitura
-- passa por esta função. Só leitura e sem valores em dinheiro.
--
-- O fornecedor sai da proposta vencedora de hoje, não da cópia guardada no pedido: quem foi
-- escrito como texto e depois ligado ao cadastro (Reconciliar) também entra na conta.

CREATE FUNCTION public.rpc_fornecedor_entregas(p_fornecedor_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
BEGIN
  IF auth.uid() IS NULL OR v_empresa IS NULL
    OR NOT COALESCE(public.user_has_feature('obras', 'viewer'), false)
    OR NOT COALESCE(public.user_has_feature('obras_cotacoes', 'viewer'), false)
    OR NOT COALESCE(public.user_has_feature('obras_fornecedores', 'viewer'), false)
  THEN
    RAISE EXCEPTION 'Sem permissão para ver as entregas' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'pedido_id', e.id, 'fornecedor_id', e.fornecedor_id, 'obra_id', e.obra_id, 'obra_nome', e.obra_nome,
      'descricao', e.descricao, 'prometida_em', e.prometida_em,
      -- Só conta como entregue quando chegou tudo: a data é a do último recebimento.
      'entregue_em', CASE WHEN e.recebida >= e.pedida THEN e.ultimo_recebimento END
    ) ORDER BY e.prometida_em DESC, e.id)
    FROM (
      SELECT s.id, s.obra_id, o.nome AS obra_nome, s.descricao,
        COALESCE(p.fornecedor_id, (s.termos_compra->>'fornecedor_id')::uuid) AS fornecedor_id,
        (s.confirmacao_fornecedor->>'previsao_entrega')::date AS prometida_em,
        COALESCE((s.termos_compra->>'quantidade')::numeric, s.quantidade) AS pedida,
        COALESCE(r.total, 0) AS recebida, r.ultimo AS ultimo_recebimento
      FROM pilar_compras.solicitacoes s
      JOIN public.obras o ON o.id = s.obra_id AND o.empresa_id = v_empresa AND o.deleted_at IS NULL
      LEFT JOIN public.obra_cotacao_proposta p
        ON p.id = (s.termos_compra->>'proposta_id')::uuid AND p.empresa_id = v_empresa
      LEFT JOIN LATERAL (
        SELECT sum(x.quantidade) AS total, max(x.data) AS ultimo
        FROM pilar_compras.recebimentos x WHERE x.solicitacao_id = s.id
      ) r ON true
      WHERE s.empresa_id = v_empresa AND s.confirmacao_fornecedor IS NOT NULL
    ) e
    WHERE e.fornecedor_id IS NOT NULL
      AND (p_fornecedor_id IS NULL OR e.fornecedor_id = p_fornecedor_id)
  ), '[]'::jsonb);
END;
$$;

COMMENT ON FUNCTION public.rpc_fornecedor_entregas(uuid) IS
  'Pedidos confirmados com o fornecedor: data prometida e data em que chegou tudo (SPEC 216).';

REVOKE ALL ON FUNCTION public.rpc_fornecedor_entregas(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_fornecedor_entregas(uuid) TO authenticated;
