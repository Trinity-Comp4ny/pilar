-- SPEC 204: conciliação de uma movimentação com vários lançamentos, ou com valor diferente.
--
-- Um Pix pode quitar três parcelas, pagar parte de uma, ou vir com juros. Cada lançamento escolhido é
-- baixado por rpc_registrar_pagamento e guardado aqui, para o "Desfazer" voltar todos.

CREATE TABLE public.extrato_movimento_alvos (
  movimento_id    uuid NOT NULL REFERENCES public.extrato_movimentos(id) ON DELETE CASCADE,
  empresa_id      uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  tipo            text NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  alvo_id         uuid NOT NULL,
  parcial         boolean NOT NULL DEFAULT false,
  estado_anterior jsonb NOT NULL,
  PRIMARY KEY (tipo, alvo_id)
);
CREATE INDEX idx_extrato_movimento_alvos_movimento ON public.extrato_movimento_alvos (movimento_id);
CREATE INDEX idx_extrato_movimento_alvos_empresa ON public.extrato_movimento_alvos (empresa_id);
COMMENT ON TABLE public.extrato_movimento_alvos IS 'SPEC 204. Lançamentos conciliados com uma mesma movimentação do extrato. Escrita só pelas funções extrato_*.';
ALTER TABLE public.extrato_movimento_alvos ENABLE ROW LEVEL SECURITY;
CREATE POLICY extrato_movimento_alvos_select ON public.extrato_movimento_alvos FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro()));
REVOKE ALL ON public.extrato_movimento_alvos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.extrato_movimento_alvos TO authenticated;
GRANT ALL ON public.extrato_movimento_alvos TO service_role;

CREATE FUNCTION seguranca.extrato_ja_conciliado(p_tipo text, p_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.extrato_movimentos m WHERE m.alvo_tipo = p_tipo AND m.alvo_id = p_id)
      OR EXISTS (SELECT 1 FROM public.extrato_movimento_alvos a WHERE a.tipo = p_tipo AND a.alvo_id = p_id);
$$;
REVOKE ALL ON FUNCTION seguranca.extrato_ja_conciliado(text, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION seguranca.extrato_candidatos(p_movimento uuid)
 RETURNS TABLE(tipo text, id uuid, descricao text, data date, em_aberto boolean, distancia integer, projeto text, contraparte text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH m AS (SELECT * FROM public.extrato_movimentos x WHERE x.id = p_movimento)
  SELECT c.* FROM (
    SELECT 'receita'::text, r.id, r.descricao, COALESCE(CASE WHEN r.status = 'Recebido' THEN r.data_recebimento END, r.data_vencimento),
      r.status <> 'Recebido', abs(m.data - COALESCE(CASE WHEN r.status = 'Recebido' THEN r.data_recebimento END, r.data_vencimento)),
      p.nome, cl.nome
    FROM m JOIN public.receitas r ON r.empresa_id = m.empresa_id AND r.valor = m.valor AND r.deleted_at IS NULL
      AND ((r.status IN ('Pendente', 'Atrasado') AND r.data_vencimento BETWEEN m.data - 45 AND m.data + 45)
        OR (r.status = 'Recebido' AND r.data_recebimento BETWEEN m.data - 3 AND m.data + 3
            AND (r.conta_id = m.conta_id OR r.conta_id IS NULL)))
    LEFT JOIN public.projetos p ON p.id = r.projeto_id
    LEFT JOIN public.clientes cl ON cl.id = r.cliente_id
    WHERE NOT seguranca.extrato_ja_conciliado('receita', r.id)
    UNION ALL
    SELECT 'despesa', d.id, d.descricao, COALESCE(CASE WHEN d.status = 'Pago' THEN d.data_pagamento END, d.data_vencimento),
      d.status <> 'Pago', abs(m.data - COALESCE(CASE WHEN d.status = 'Pago' THEN d.data_pagamento END, d.data_vencimento)),
      p.nome, f.nome
    FROM m JOIN public.despesas d ON d.empresa_id = m.empresa_id AND d.valor = -m.valor AND d.deleted_at IS NULL
      -- Compra no cartão sai do banco pela fatura, não por ela mesma.
      AND d.cartao_id IS NULL
      AND ((d.status IN ('Pendente', 'Atrasado') AND d.data_vencimento BETWEEN m.data - 45 AND m.data + 45)
        OR (d.status = 'Pago' AND d.data_pagamento BETWEEN m.data - 3 AND m.data + 3
            AND (d.conta_id = m.conta_id OR d.conta_id IS NULL)))
    LEFT JOIN public.projetos p ON p.id = d.projeto_id
    LEFT JOIN public.fornecedores f ON f.id = d.fornecedor_id
    WHERE NOT seguranca.extrato_ja_conciliado('despesa', d.id)
    UNION ALL
    SELECT 'transferencia', t.id, COALESCE(NULLIF(btrim(t.descricao), ''), 'Transferência entre contas'),
      t.data_transferencia::date, false, abs(m.data - t.data_transferencia::date), NULL, co.nome || ' para ' || cd.nome
    FROM m JOIN public.transferencias t ON t.empresa_id = m.empresa_id AND t.valor = abs(m.valor) AND t.deleted_at IS NULL
      AND m.conta_id = CASE WHEN m.valor < 0 THEN t.conta_origem_id ELSE t.conta_destino_id END
      AND t.data_transferencia::date BETWEEN m.data - 3 AND m.data + 3
    JOIN public.contas co ON co.id = t.conta_origem_id
    JOIN public.contas cd ON cd.id = t.conta_destino_id
    WHERE NOT EXISTS (SELECT 1 FROM public.extrato_movimentos o
      WHERE o.alvo_tipo = 'transferencia' AND o.alvo_id = t.id AND o.conta_id = m.conta_id)
  ) AS c(tipo, id, descricao, data, em_aberto, distancia, projeto, contraparte)
  ORDER BY c.distancia, c.data, c.id
  LIMIT 8;
$function$;

-- Lançamentos que podem compor a movimentação: em aberto, ou já baixados nesta conta perto da data.
CREATE FUNCTION public.extrato_buscar_lancamentos(p_movimento uuid, p_busca text DEFAULT NULL)
RETURNS TABLE (tipo text, id uuid, descricao text, valor numeric, data date, em_aberto boolean, projeto text, contraparte text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_empresa uuid := seguranca.extrato_empresa();
  v_mov public.extrato_movimentos;
  v_busca text := NULLIF(btrim(COALESCE(p_busca, '')), '');
BEGIN
  SELECT * INTO v_mov FROM public.extrato_movimentos m WHERE m.id = p_movimento AND m.empresa_id = public.get_user_empresa_id();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'movimentação não encontrada' USING ERRCODE = 'P0002';
  END IF;
  RETURN QUERY
  SELECT l.tipo, l.id, l.descricao, l.valor, x.dia, x.aberto, l.projeto_nome, l.contraparte_nome
  FROM public.lancamentos l
  CROSS JOIN LATERAL (SELECT l.status IN ('Pendente', 'Atrasado') AS aberto,
    CASE WHEN l.status IN ('Pendente', 'Atrasado') THEN l.data_vencimento ELSE l.data_efetivacao END AS dia) x
  WHERE l.empresa_id = v_empresa
    AND l.tipo = CASE WHEN v_mov.valor > 0 THEN 'receita' ELSE 'despesa' END
    AND l.cartao_id IS NULL AND l.fatura_id IS NULL
    AND (x.aberto OR (l.status IN ('Recebido', 'Pago') AND l.data_efetivacao BETWEEN v_mov.data - 3 AND v_mov.data + 3
      AND (l.conta_id = v_mov.conta_id OR l.conta_id IS NULL)))
    AND NOT seguranca.extrato_ja_conciliado(l.tipo, l.id)
    AND (v_busca IS NULL
      OR concat_ws(' ', l.descricao, l.contraparte_nome, l.projeto_nome, l.nota_fiscal) ILIKE '%' || v_busca || '%'
      OR (v_busca ~ '^[0-9][0-9.]*(,[0-9]{0,2})?$'
        AND replace(l.valor::numeric(14,2)::text, '.', ',') LIKE replace(v_busca, '.', '') || '%'))
  ORDER BY (word_similarity(lower(COALESCE(l.contraparte_nome, l.descricao)), lower(v_mov.descricao)) >= 0.5) DESC,
    abs(x.dia - v_mov.data) NULLS LAST, l.id
  LIMIT 40;
END;
$$;
REVOKE ALL ON FUNCTION public.extrato_buscar_lancamentos(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.extrato_buscar_lancamentos(uuid, text) TO authenticated;

-- Itens: [{"alvo": uuid, "principal": n, "juros": n, "desconto": n}]. A soma tem que dar o valor do banco.
CREATE FUNCTION public.extrato_conciliar_varios(p_movimento uuid, p_itens jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := seguranca.extrato_empresa();
  v_mov public.extrato_movimentos;
  v_tipo text;
  v_item record;
  v_l record;
  v_baixado uuid;
  v_primeiro uuid;
  v_soma numeric := 0;
BEGIN
  IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(p_itens) NOT BETWEEN 1 AND 40 THEN
    RAISE EXCEPTION 'escolha de 1 a 40 lançamentos' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_mov FROM public.extrato_movimentos m WHERE m.id = p_movimento AND m.empresa_id = v_empresa FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'movimentação não encontrada' USING ERRCODE = 'P0002';
  END IF;
  IF v_mov.situacao <> 'aberta' THEN
    RAISE EXCEPTION 'a movimentação "%" já foi resolvida', v_mov.descricao USING ERRCODE = '55000';
  END IF;
  v_tipo := CASE WHEN v_mov.valor > 0 THEN 'receita' ELSE 'despesa' END;

  FOR v_item IN
    SELECT (e ->> 'alvo')::uuid AS alvo, (e ->> 'principal')::numeric AS principal,
      COALESCE((e ->> 'juros')::numeric, 0) AS juros, COALESCE((e ->> 'desconto')::numeric, 0) AS desconto
    FROM jsonb_array_elements(p_itens) e ORDER BY 1
  LOOP
    -- Tranca antes de conferir: dois usuários não conciliam o mesmo lançamento.
    IF v_tipo = 'receita' THEN
      SELECT r.descricao, r.valor, r.status::text AS status, r.data_recebimento AS dia, r.conta_id INTO v_l
      FROM public.receitas r WHERE r.id = v_item.alvo AND r.empresa_id = v_empresa AND r.deleted_at IS NULL FOR UPDATE;
    ELSE
      SELECT d.descricao, d.valor, d.status::text AS status, d.data_pagamento AS dia, d.conta_id INTO v_l
      FROM public.despesas d WHERE d.id = v_item.alvo AND d.empresa_id = v_empresa AND d.deleted_at IS NULL AND d.cartao_id IS NULL FOR UPDATE;
    END IF;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'lançamento não encontrado' USING ERRCODE = 'P0002';
    END IF;
    IF seguranca.extrato_ja_conciliado(v_tipo, v_item.alvo) THEN
      RAISE EXCEPTION 'o lançamento "%" já foi conciliado', v_l.descricao USING ERRCODE = '55000';
    END IF;

    IF v_l.status IN ('Pendente', 'Atrasado') THEN
      v_baixado := public.rpc_registrar_pagamento(v_tipo, v_item.alvo, v_mov.data, v_item.principal, v_mov.conta_id,
        v_item.juros, 0, v_item.desconto);
    ELSIF v_l.status IN ('Recebido', 'Pago') AND v_item.principal = v_l.valor AND v_item.juros = 0 AND v_item.desconto = 0
      AND COALESCE(v_l.conta_id, v_mov.conta_id) = v_mov.conta_id THEN
      -- Já baixado: só completa a conta que faltava.
      v_baixado := v_item.alvo;
      IF v_tipo = 'receita' THEN
        UPDATE public.receitas SET conta_id = v_mov.conta_id WHERE id = v_baixado;
      ELSE
        UPDATE public.despesas SET conta_id = v_mov.conta_id WHERE id = v_baixado;
      END IF;
    ELSE
      RAISE EXCEPTION 'o lançamento "%" mudou: atualize a tela e confira', v_l.descricao USING ERRCODE = '55000';
    END IF;

    INSERT INTO public.extrato_movimento_alvos (movimento_id, empresa_id, tipo, alvo_id, parcial, estado_anterior)
    VALUES (v_mov.id, v_empresa, v_tipo, v_baixado, v_baixado <> v_item.alvo,
      jsonb_build_object('status', v_l.status, 'data', v_l.dia, 'conta_id', v_l.conta_id));
    v_primeiro := COALESCE(v_primeiro, v_baixado);
    v_soma := v_soma + v_item.principal + v_item.juros - v_item.desconto;
  END LOOP;

  IF v_soma <> abs(v_mov.valor) THEN
    RAISE EXCEPTION 'a soma dos lançamentos não bate com o valor do extrato' USING ERRCODE = '22023';
  END IF;
  UPDATE public.extrato_movimentos m SET situacao = 'conciliada', alvo_tipo = v_tipo, alvo_id = v_primeiro,
    criou_alvo = false, decidido_por = auth.uid(), decidido_em = now()
  WHERE m.id = v_mov.id;
END;
$$;
REVOKE ALL ON FUNCTION public.extrato_conciliar_varios(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.extrato_conciliar_varios(uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.extrato_desfazer(p_movimento uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_empresa uuid := seguranca.extrato_empresa();
  v_mov public.extrato_movimentos;
  v_a public.extrato_movimento_alvos;
BEGIN
  SELECT * INTO v_mov FROM public.extrato_movimentos m
  WHERE m.id = p_movimento AND m.empresa_id = v_empresa AND m.situacao <> 'aberta' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'movimentação não encontrada ou ainda em aberto' USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (SELECT 1 FROM public.extrato_movimento_alvos a WHERE a.movimento_id = v_mov.id) THEN
    FOR v_a IN SELECT * FROM public.extrato_movimento_alvos a WHERE a.movimento_id = v_mov.id LOOP
      -- O parcial sai e o gatilho devolve o valor ao título; o quitado volta ao que era.
      IF v_a.tipo = 'receita' THEN
        UPDATE public.receitas r SET deleted_at = now() WHERE v_a.parcial AND r.id = v_a.alvo_id AND r.deleted_at IS NULL;
        UPDATE public.receitas r SET status = (v_a.estado_anterior ->> 'status')::public.status_financeiro,
          data_recebimento = (v_a.estado_anterior ->> 'data')::date, conta_id = (v_a.estado_anterior ->> 'conta_id')::uuid
        WHERE NOT v_a.parcial AND r.id = v_a.alvo_id AND r.status = 'Recebido';
      ELSE
        UPDATE public.despesas d SET deleted_at = now() WHERE v_a.parcial AND d.id = v_a.alvo_id AND d.deleted_at IS NULL;
        UPDATE public.despesas d SET status = (v_a.estado_anterior ->> 'status')::public.status_financeiro,
          data_pagamento = (v_a.estado_anterior ->> 'data')::date, conta_id = (v_a.estado_anterior ->> 'conta_id')::uuid
        WHERE NOT v_a.parcial AND d.id = v_a.alvo_id AND d.status = 'Pago';
      END IF;
    END LOOP;
    DELETE FROM public.extrato_movimento_alvos a WHERE a.movimento_id = v_mov.id;
  ELSIF v_mov.criou_alvo AND v_mov.alvo_tipo = 'receita' THEN
    UPDATE public.receitas r SET deleted_at = now() WHERE r.id = v_mov.alvo_id AND r.empresa_id = v_empresa AND r.deleted_at IS NULL;
  ELSIF v_mov.criou_alvo THEN
    UPDATE public.despesas d SET deleted_at = now() WHERE d.id = v_mov.alvo_id AND d.empresa_id = v_empresa AND d.deleted_at IS NULL;
  ELSIF v_mov.alvo_tipo = 'receita' THEN
    UPDATE public.receitas r SET status = (v_mov.estado_anterior ->> 'status')::public.status_financeiro,
      data_recebimento = (v_mov.estado_anterior ->> 'data')::date, conta_id = (v_mov.estado_anterior ->> 'conta_id')::uuid
    WHERE r.id = v_mov.alvo_id AND r.empresa_id = v_empresa AND r.status = 'Recebido';
  ELSIF v_mov.alvo_tipo = 'despesa' THEN
    UPDATE public.despesas d SET status = (v_mov.estado_anterior ->> 'status')::public.status_financeiro,
      data_pagamento = (v_mov.estado_anterior ->> 'data')::date, conta_id = (v_mov.estado_anterior ->> 'conta_id')::uuid
    WHERE d.id = v_mov.alvo_id AND d.empresa_id = v_empresa AND d.status = 'Pago';
  END IF;

  UPDATE public.extrato_movimentos m SET situacao = 'aberta', alvo_tipo = NULL, alvo_id = NULL, criou_alvo = false,
    estado_anterior = NULL, motivo = NULL, decidido_por = auth.uid(), decidido_em = now()
  WHERE m.id = v_mov.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.extrato_fila(p_conta uuid)
 RETURNS TABLE(id uuid, data date, descricao text, valor numeric, situacao text, motivo text, criou_alvo boolean, decidido_em timestamp with time zone, decidido_por text, alvo jsonb, candidatos jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT m.id, m.data, m.descricao, m.valor, m.situacao, m.motivo, m.criou_alvo, m.decidido_em,
    NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
    CASE WHEN m.alvo_id IS NOT NULL THEN jsonb_build_object('tipo', m.alvo_tipo, 'id', m.alvo_id,
      'descricao', COALESCE(varios.nomes, r.descricao, d.descricao, NULLIF(btrim(t.descricao), ''), 'Transferência entre contas'),
      'projeto', p.nome,
      'excluido', COALESCE(r.deleted_at, d.deleted_at, t.deleted_at) IS NOT NULL OR COALESCE(r.id, d.id, t.id) IS NULL) END,
    CASE WHEN m.situacao = 'aberta' THEN COALESCE(
      (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.distancia, c.data, c.id) FROM seguranca.extrato_candidatos(m.id) c), '[]'::jsonb)
      ELSE '[]'::jsonb END
  FROM public.extrato_movimentos m
  LEFT JOIN public.profiles pr ON pr.id = m.decidido_por
  LEFT JOIN public.receitas r ON m.alvo_tipo = 'receita' AND r.id = m.alvo_id
  LEFT JOIN public.despesas d ON m.alvo_tipo = 'despesa' AND d.id = m.alvo_id
  LEFT JOIN public.transferencias t ON m.alvo_tipo = 'transferencia' AND t.id = m.alvo_id
  LEFT JOIN LATERAL (
    SELECT count(*) || ' lançamentos: ' || string_agg(COALESCE(ar.descricao, ad.descricao), ', ' ORDER BY COALESCE(ar.data_vencimento, ad.data_vencimento), a.alvo_id) AS nomes
    FROM public.extrato_movimento_alvos a
    LEFT JOIN public.receitas ar ON a.tipo = 'receita' AND ar.id = a.alvo_id
    LEFT JOIN public.despesas ad ON a.tipo = 'despesa' AND ad.id = a.alvo_id
    WHERE a.movimento_id = m.id HAVING count(*) > 1
  ) varios ON true
  LEFT JOIN public.projetos p ON p.id = COALESCE(r.projeto_id, d.projeto_id)
  WHERE m.conta_id = p_conta
    AND m.empresa_id = public.get_user_empresa_id()
    AND public.can_view_financeiro()
    AND NOT seguranca.eh_app_externo()
    -- Tudo que está aberto, mais o decidido recente: a fila não cresce para sempre.
    AND (m.situacao = 'aberta' OR m.data >= current_date - 120)
  ORDER BY m.data DESC, m.id
  LIMIT 1000;
$function$;
