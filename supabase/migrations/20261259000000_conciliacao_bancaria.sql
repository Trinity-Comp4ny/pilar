-- SPEC 178: conciliação bancária.
--
-- O extrato (OFX, CSV, planilha ou PDF) vira uma fila de movimentações por conta. Para cada uma,
-- uma REGRA (sem IA) procura o lançamento correspondente: mesmo tipo, mesmo valor, data perto.
-- Conciliar só dá baixa no que já existe. Criar lançamento novo é outro comando, sempre explícito.
-- Reimportar não duplica: a chave de cada linha é conta + data + valor + descrição + ocorrência.

CREATE TABLE public.extrato_importacoes (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id    uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  conta_id      uuid NOT NULL REFERENCES public.contas(id) ON DELETE CASCADE,
  arquivo_nome  text NOT NULL CHECK (length(arquivo_nome) BETWEEN 1 AND 200),
  arquivo_hash  text NOT NULL CHECK (arquivo_hash ~ '^[0-9a-f]{64}$'),
  de            date NOT NULL,
  ate           date NOT NULL,
  novas         integer NOT NULL DEFAULT 0,
  repetidas     integer NOT NULL DEFAULT 0,
  criado_por    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conta_id, arquivo_hash)
);
CREATE INDEX idx_extrato_importacoes_empresa ON public.extrato_importacoes (empresa_id, criado_em DESC);
CREATE INDEX idx_extrato_importacoes_criado_por ON public.extrato_importacoes (criado_por);

CREATE TABLE public.extrato_movimentos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id      uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  conta_id        uuid NOT NULL REFERENCES public.contas(id) ON DELETE CASCADE,
  importacao_id   uuid NOT NULL REFERENCES public.extrato_importacoes(id) ON DELETE CASCADE,
  data            date NOT NULL,
  descricao       text NOT NULL,
  valor           numeric(14,2) NOT NULL CHECK (valor <> 0),
  chave           text NOT NULL,
  situacao        text NOT NULL DEFAULT 'aberta' CHECK (situacao IN ('aberta', 'conciliada', 'ignorada')),
  alvo_tipo       text CHECK (alvo_tipo IN ('receita', 'despesa', 'transferencia')),
  alvo_id         uuid,
  criou_alvo      boolean NOT NULL DEFAULT false,
  estado_anterior jsonb,
  motivo          text CHECK (length(motivo) <= 300),
  decidido_por    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decidido_em     timestamptz,
  UNIQUE (conta_id, chave),
  CHECK ((situacao = 'conciliada') = (alvo_id IS NOT NULL AND alvo_tipo IS NOT NULL))
);
CREATE INDEX idx_extrato_movimentos_empresa ON public.extrato_movimentos (empresa_id, situacao, data DESC);
CREATE INDEX idx_extrato_movimentos_importacao ON public.extrato_movimentos (importacao_id);
CREATE INDEX idx_extrato_movimentos_decidido_por ON public.extrato_movimentos (decidido_por);
-- Um lançamento casa com uma movimentação só. A transferência tem dois lados: um por conta.
CREATE UNIQUE INDEX uq_extrato_movimentos_alvo ON public.extrato_movimentos
  (alvo_tipo, alvo_id, (CASE WHEN alvo_tipo = 'transferencia' THEN conta_id END)) NULLS NOT DISTINCT
  WHERE alvo_id IS NOT NULL;

COMMENT ON TABLE public.extrato_importacoes IS 'SPEC 178. Um arquivo de extrato lido por conta. Escrita só por extrato_importar().';
COMMENT ON TABLE public.extrato_movimentos IS 'SPEC 178. Linha do extrato e com qual lançamento ela foi conciliada. Escrita só pelas funções extrato_*.';

ALTER TABLE public.extrato_importacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extrato_movimentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY extrato_importacoes_select ON public.extrato_importacoes FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro()));
CREATE POLICY extrato_movimentos_select ON public.extrato_movimentos FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro()));
REVOKE ALL ON public.extrato_importacoes, public.extrato_movimentos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.extrato_importacoes, public.extrato_movimentos TO authenticated;
GRANT ALL ON public.extrato_importacoes, public.extrato_movimentos TO service_role;

-- Porteiro das escritas: empresa de quem chama, com acesso ao financeiro e fora de app externo.
CREATE FUNCTION seguranca.extrato_empresa()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
BEGIN
  IF v_empresa IS NULL OR seguranca.eh_app_externo() OR NOT COALESCE(public.can_view_financeiro(), false) THEN
    RAISE EXCEPTION 'sem acesso ao financeiro' USING ERRCODE = '42501';
  END IF;
  RETURN v_empresa;
END;
$$;
REVOKE ALL ON FUNCTION seguranca.extrato_empresa() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Importar
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.extrato_importar(p_conta uuid, p_arquivo text, p_hash text, p_linhas jsonb)
RETURNS TABLE (importacao_id uuid, novas integer, repetidas integer, ja_importado_em timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_empresa uuid := seguranca.extrato_empresa();
  v_total integer;
  v_id uuid;
  v_em timestamptz;
  v_novas integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.contas c WHERE c.id = p_conta AND c.empresa_id = v_empresa AND c.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'conta não encontrada' USING ERRCODE = 'P0002';
  END IF;
  IF jsonb_typeof(p_linhas) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'extrato sem movimentações' USING ERRCODE = '22023';
  END IF;
  v_total := jsonb_array_length(p_linhas);
  IF v_total NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'o extrato precisa ter de 1 a 1.000 movimentações' USING ERRCODE = '22023';
  END IF;

  -- Duas importações da mesma conta ao mesmo tempo entram uma de cada vez.
  PERFORM pg_advisory_xact_lock(hashtextextended('extrato:' || p_conta::text, 0));

  SELECT i.id, i.criado_em INTO v_id, v_em
  FROM public.extrato_importacoes i WHERE i.conta_id = p_conta AND i.arquivo_hash = p_hash;
  IF FOUND THEN
    RETURN QUERY SELECT v_id, 0, v_total, v_em;
    RETURN;
  END IF;

  INSERT INTO public.extrato_importacoes (empresa_id, conta_id, arquivo_nome, arquivo_hash, de, ate, criado_por)
  SELECT v_empresa, p_conta, left(btrim(p_arquivo), 200), p_hash, min((l ->> 'data')::date), max((l ->> 'data')::date), auth.uid()
  FROM jsonb_array_elements(p_linhas) l
  RETURNING id INTO v_id;

  -- A ocorrência separa dois PIX iguais no mesmo dia; o resto da chave reconhece a linha já lida.
  INSERT INTO public.extrato_movimentos (empresa_id, conta_id, importacao_id, data, descricao, valor, chave)
  SELECT v_empresa, p_conta, v_id, x.data, x.descricao, x.valor,
    encode(digest(concat_ws('|', x.data, x.valor, lower(x.descricao),
      row_number() OVER (PARTITION BY x.data, x.valor, lower(x.descricao) ORDER BY x.n)), 'sha256'), 'hex')
  FROM (
    SELECT e.n, (e.l ->> 'data')::date AS data, round((e.l ->> 'valor')::numeric, 2) AS valor,
      left(btrim(regexp_replace(e.l ->> 'descricao', '\s+', ' ', 'g')), 300) AS descricao
    FROM jsonb_array_elements(p_linhas) WITH ORDINALITY AS e(l, n)
  ) x
  ON CONFLICT (conta_id, chave) DO NOTHING;
  GET DIAGNOSTICS v_novas = ROW_COUNT;

  UPDATE public.extrato_importacoes i SET novas = v_novas, repetidas = v_total - v_novas WHERE i.id = v_id;
  RETURN QUERY SELECT v_id, v_novas, v_total - v_novas, NULL::timestamptz;
END;
$$;

-- ---------------------------------------------------------------------------
-- Procurar o par
-- ---------------------------------------------------------------------------
-- Lançamentos que podem corresponder à movimentação. Quem decide se há um par claro é a tela:
--   * em aberto, com vencimento até 45 dias antes ou depois (cliente paga atrasado ou adianta);
--   * já baixado na mesma conta (ou sem conta), pago até 3 dias antes ou depois;
--   * transferência da conta, até 3 dias.
CREATE FUNCTION seguranca.extrato_candidatos(p_movimento uuid)
RETURNS TABLE (tipo text, id uuid, descricao text, data date, em_aberto boolean, distancia integer, projeto text, contraparte text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
    WHERE NOT EXISTS (SELECT 1 FROM public.extrato_movimentos o WHERE o.alvo_tipo = 'receita' AND o.alvo_id = r.id)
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
    WHERE NOT EXISTS (SELECT 1 FROM public.extrato_movimentos o WHERE o.alvo_tipo = 'despesa' AND o.alvo_id = d.id)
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
$$;
REVOKE ALL ON FUNCTION seguranca.extrato_candidatos(uuid) FROM PUBLIC, anon, authenticated;

-- A fila da tela: aberta com os candidatos, decidida com o lançamento a que se liga.
CREATE FUNCTION public.extrato_fila(p_conta uuid)
RETURNS TABLE (
  id uuid, data date, descricao text, valor numeric, situacao text, motivo text, criou_alvo boolean,
  decidido_em timestamptz, decidido_por text, alvo jsonb, candidatos jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT m.id, m.data, m.descricao, m.valor, m.situacao, m.motivo, m.criou_alvo, m.decidido_em,
    NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
    CASE WHEN m.alvo_id IS NOT NULL THEN jsonb_build_object('tipo', m.alvo_tipo, 'id', m.alvo_id,
      'descricao', COALESCE(r.descricao, d.descricao, NULLIF(btrim(t.descricao), ''), 'Transferência entre contas'),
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
  LEFT JOIN public.projetos p ON p.id = COALESCE(r.projeto_id, d.projeto_id)
  WHERE m.conta_id = p_conta
    AND m.empresa_id = public.get_user_empresa_id()
    AND public.can_view_financeiro()
    AND NOT seguranca.eh_app_externo()
    -- Tudo que está aberto, mais o decidido recente: a fila não cresce para sempre.
    AND (m.situacao = 'aberta' OR m.data >= current_date - 120)
  ORDER BY m.data DESC, m.id
  LIMIT 1000;
$$;

-- ---------------------------------------------------------------------------
-- Decidir
-- ---------------------------------------------------------------------------
-- Lote inteiro numa transação: ou entram todas as baixas ou nenhuma.
CREATE FUNCTION public.extrato_conciliar(p_pares jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := seguranca.extrato_empresa();
  v_par record;
  v_mov public.extrato_movimentos;
  v_antes jsonb;
  v_feitos integer := 0;
BEGIN
  IF jsonb_typeof(p_pares) IS DISTINCT FROM 'array' OR jsonb_array_length(p_pares) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'escolha de 1 a 200 movimentações' USING ERRCODE = '22023';
  END IF;

  FOR v_par IN
    SELECT (e ->> 'movimento')::uuid AS movimento, e ->> 'tipo' AS tipo, (e ->> 'alvo')::uuid AS alvo
    FROM jsonb_array_elements(p_pares) e ORDER BY 1
  LOOP
    SELECT * INTO v_mov FROM public.extrato_movimentos m
    WHERE m.id = v_par.movimento AND m.empresa_id = v_empresa FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'movimentação não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_mov.situacao <> 'aberta' THEN
      RAISE EXCEPTION 'a movimentação "%" já foi resolvida', v_mov.descricao USING ERRCODE = '55000';
    END IF;
    v_antes := NULL;

    -- Tranca o lançamento ANTES de conferir se ele ainda serve de par.
    IF v_par.tipo = 'receita' THEN
      SELECT jsonb_build_object('status', r.status, 'data', r.data_recebimento, 'conta_id', r.conta_id) INTO v_antes
      FROM public.receitas r WHERE r.id = v_par.alvo AND r.empresa_id = v_empresa FOR UPDATE;
    ELSIF v_par.tipo = 'despesa' THEN
      SELECT jsonb_build_object('status', d.status, 'data', d.data_pagamento, 'conta_id', d.conta_id) INTO v_antes
      FROM public.despesas d WHERE d.id = v_par.alvo AND d.empresa_id = v_empresa FOR UPDATE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM seguranca.extrato_candidatos(v_mov.id) c WHERE c.tipo = v_par.tipo AND c.id = v_par.alvo) THEN
      RAISE EXCEPTION 'o lançamento escolhido para "%" não corresponde mais ao extrato', v_mov.descricao USING ERRCODE = '55000';
    END IF;

    -- Já baixado: mantém a data e só completa a conta que faltava.
    IF v_par.tipo = 'receita' THEN
      UPDATE public.receitas r SET status = 'Recebido', conta_id = v_mov.conta_id,
        data_recebimento = CASE WHEN v_antes ->> 'status' = 'Recebido' THEN r.data_recebimento ELSE v_mov.data END
      WHERE r.id = v_par.alvo;
    ELSIF v_par.tipo = 'despesa' THEN
      UPDATE public.despesas d SET status = 'Pago', conta_id = v_mov.conta_id,
        data_pagamento = CASE WHEN v_antes ->> 'status' = 'Pago' THEN d.data_pagamento ELSE v_mov.data END
      WHERE d.id = v_par.alvo;
    END IF;

    UPDATE public.extrato_movimentos m SET situacao = 'conciliada', alvo_tipo = v_par.tipo, alvo_id = v_par.alvo,
      criou_alvo = false, estado_anterior = v_antes, decidido_por = auth.uid(), decidido_em = now()
    WHERE m.id = v_mov.id;
    v_feitos := v_feitos + 1;
  END LOOP;
  RETURN v_feitos;
END;
$$;

-- Movimentação sem lançamento: cria um, já efetivado na data do banco.
CREATE FUNCTION public.extrato_lancar(p_movimento uuid, p_descricao text, p_categoria uuid DEFAULT NULL, p_projeto uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := seguranca.extrato_empresa();
  v_mov public.extrato_movimentos;
  v_alvo uuid;
BEGIN
  SELECT * INTO v_mov FROM public.extrato_movimentos m
  WHERE m.id = p_movimento AND m.empresa_id = v_empresa AND m.situacao = 'aberta' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'movimentação não encontrada ou já resolvida' USING ERRCODE = 'P0002';
  END IF;
  IF length(btrim(COALESCE(p_descricao, ''))) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'informe a descrição' USING ERRCODE = '22023';
  END IF;
  IF p_categoria IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categorias_financeiras c
      WHERE c.id = p_categoria AND c.empresa_id = v_empresa AND c.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'categoria não encontrada' USING ERRCODE = 'P0002';
  END IF;
  IF p_projeto IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.projetos p
      WHERE p.id = p_projeto AND p.empresa_id = v_empresa AND p.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'projeto não encontrado' USING ERRCODE = 'P0002';
  END IF;

  IF v_mov.valor > 0 THEN
    INSERT INTO public.receitas (empresa_id, descricao, valor, data_vencimento, data_recebimento, status, conta_id, categoria_id, projeto_id)
    VALUES (v_empresa, btrim(p_descricao), v_mov.valor, v_mov.data, v_mov.data, 'Recebido', v_mov.conta_id, p_categoria, p_projeto)
    RETURNING id INTO v_alvo;
  ELSE
    INSERT INTO public.despesas (empresa_id, descricao, valor, data_vencimento, data_pagamento, status, conta_id, categoria_id, projeto_id)
    VALUES (v_empresa, btrim(p_descricao), -v_mov.valor, v_mov.data, v_mov.data, 'Pago', v_mov.conta_id, p_categoria, p_projeto)
    RETURNING id INTO v_alvo;
  END IF;

  UPDATE public.extrato_movimentos m SET situacao = 'conciliada', alvo_id = v_alvo, criou_alvo = true,
    alvo_tipo = CASE WHEN v_mov.valor > 0 THEN 'receita' ELSE 'despesa' END,
    decidido_por = auth.uid(), decidido_em = now()
  WHERE m.id = v_mov.id;
  RETURN v_alvo;
END;
$$;

CREATE FUNCTION public.extrato_ignorar(p_movimento uuid, p_motivo text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := seguranca.extrato_empresa();
BEGIN
  IF length(btrim(COALESCE(p_motivo, ''))) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'informe o motivo' USING ERRCODE = '22023';
  END IF;
  UPDATE public.extrato_movimentos m SET situacao = 'ignorada', motivo = btrim(p_motivo), decidido_por = auth.uid(), decidido_em = now()
  WHERE m.id = p_movimento AND m.empresa_id = v_empresa AND m.situacao = 'aberta';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'movimentação não encontrada ou já resolvida' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

-- Volta a movimentação para a fila e o lançamento para como estava antes.
CREATE FUNCTION public.extrato_desfazer(p_movimento uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := seguranca.extrato_empresa();
  v_mov public.extrato_movimentos;
BEGIN
  SELECT * INTO v_mov FROM public.extrato_movimentos m
  WHERE m.id = p_movimento AND m.empresa_id = v_empresa AND m.situacao <> 'aberta' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'movimentação não encontrada ou ainda em aberto' USING ERRCODE = 'P0002';
  END IF;

  IF v_mov.criou_alvo AND v_mov.alvo_tipo = 'receita' THEN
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
$$;

REVOKE ALL ON FUNCTION public.extrato_importar(uuid, text, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.extrato_fila(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.extrato_conciliar(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.extrato_lancar(uuid, text, uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.extrato_ignorar(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.extrato_desfazer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.extrato_importar(uuid, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.extrato_fila(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.extrato_conciliar(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.extrato_lancar(uuid, text, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.extrato_ignorar(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.extrato_desfazer(uuid) TO authenticated;
