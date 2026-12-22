-- Recorrência que se repete de verdade e desconto que não apaga o valor original (SPEC 199).
--
-- Recorrência: marcar "despesa recorrente" gravava a marca e nada acontecia, porque nenhuma rotina chamava a
-- função de gerar. E, se chamada, ela criaria repetições em cadeia (cada filha também era recorrente) e
-- perderia centro de custo, forma de pagamento, cartão e competência.
-- Agora a marca fica sempre no ÚLTIMO lançamento da série: mudar o valor nele vale dali para frente, desmarcar
-- ou excluir encerra. A rotina diária mantém a série criada 60 dias à frente. Vale também para receita.
--
-- Desconto: quitar com desconto trocava o valor da parcela. valor continua sendo o dinheiro que entrou ou saiu
-- (saldos e relatórios leem dele); valor_original guarda quanto era, e volta se a baixa for desfeita.

ALTER TABLE public.receitas
  ADD COLUMN recorrente boolean NOT NULL DEFAULT false,
  ADD COLUMN periodicidade text CHECK (periodicidade IN ('mensal', 'trimestral', 'semestral', 'anual')),
  ADD COLUMN receita_pai_id uuid REFERENCES public.receitas(id) ON DELETE SET NULL,
  ADD COLUMN valor_original numeric(12,2);
ALTER TABLE public.despesas ADD COLUMN valor_original numeric(12,2);
CREATE INDEX receitas_pai ON public.receitas (receita_pai_id) WHERE receita_pai_id IS NOT NULL;
CREATE INDEX receitas_recorrentes ON public.receitas (data_vencimento) WHERE recorrente AND deleted_at IS NULL;
CREATE INDEX despesas_recorrentes ON public.despesas (data_vencimento) WHERE recorrente AND deleted_at IS NULL;

CREATE OR REPLACE VIEW public.lancamentos WITH (security_invoker = true) AS
 SELECT r.id,
    r.empresa_id,
    'receita'::text AS tipo,
    r.descricao,
    r.valor,
    r.data_vencimento,
    r.data_recebimento AS data_efetivacao,
    r.data_competencia,
    (r.status)::text AS status,
    r.categoria_id,
    r.projeto_id,
    r.conta_id,
    r.centro_custo_id,
    r.tags,
    r.cliente_id AS contraparte_id,
    'cliente'::text AS contraparte_tipo,
    NULL::uuid AS cartao_id,
    NULL::uuid AS fatura_id,
    r.forma_pagamento,
    r.grupo_parcela,
    r.parcela_numero,
    r.parcela_total,
    gp.tipo_grupo AS grupo_tipo,
    gp.status_agregado AS grupo_status,
    gp.total_original AS grupo_total_original,
    r.nota_fiscal,
    r.observacao,
    r.created_by,
    r.updated_by,
    r.created_at,
    r.updated_at,
    r.deleted_at,
    NULL::uuid AS transferencia_par_id,
    cat.nome AS categoria_nome,
    pj.codigo_projeto AS projeto_codigo,
    cl.nome AS contraparte_nome,
    co.nome AS conta_nome,
    false AS is_fatura_payment,
    r.recorrente,
    r.periodicidade,
    pj.nome AS projeto_nome,
    r.valor_original
   FROM (((((receitas r
     LEFT JOIN grupos_parcela gp ON ((gp.id = r.grupo_parcela)))
     LEFT JOIN categorias_financeiras cat ON ((cat.id = r.categoria_id)))
     LEFT JOIN projetos pj ON ((pj.id = r.projeto_id)))
     LEFT JOIN clientes cl ON ((cl.id = r.cliente_id)))
     LEFT JOIN contas co ON ((co.id = r.conta_id)))
  WHERE (r.deleted_at IS NULL)
UNION ALL
 SELECT d.id,
    d.empresa_id,
    'despesa'::text AS tipo,
    d.descricao,
    d.valor,
    d.data_vencimento,
    d.data_pagamento AS data_efetivacao,
    d.data_competencia,
    (d.status)::text AS status,
    d.categoria_id,
    d.projeto_id,
    d.conta_id,
    d.centro_custo_id,
    d.tags,
    d.fornecedor_id AS contraparte_id,
    'fornecedor'::text AS contraparte_tipo,
    d.cartao_id,
    d.fatura_id,
    d.forma_pagamento,
    d.grupo_parcela,
    d.parcela_numero,
    d.parcela_total,
    gp.tipo_grupo AS grupo_tipo,
    gp.status_agregado AS grupo_status,
    gp.total_original AS grupo_total_original,
    d.nota_fiscal,
    d.observacao,
    d.created_by,
    d.updated_by,
    d.created_at,
    d.updated_at,
    d.deleted_at,
    NULL::uuid AS transferencia_par_id,
    cat.nome AS categoria_nome,
    pj.codigo_projeto AS projeto_codigo,
    fo.nome AS contraparte_nome,
    co.nome AS conta_nome,
    COALESCE(d.is_fatura_payment, false) AS is_fatura_payment,
    d.recorrente,
    d.periodicidade,
    pj.nome AS projeto_nome,
    d.valor_original
   FROM (((((despesas d
     LEFT JOIN grupos_parcela gp ON ((gp.id = d.grupo_parcela)))
     LEFT JOIN categorias_financeiras cat ON ((cat.id = d.categoria_id)))
     LEFT JOIN projetos pj ON ((pj.id = d.projeto_id)))
     LEFT JOIN fornecedores fo ON ((fo.id = d.fornecedor_id)))
     LEFT JOIN contas co ON ((co.id = d.conta_id)))
  WHERE (d.deleted_at IS NULL)
UNION ALL
 SELECT t.id,
    t.empresa_id,
    'transferencia'::text AS tipo,
    COALESCE(t.descricao, ('Transferência → '::text || cd.nome)) AS descricao,
    t.valor,
    t.data_transferencia AS data_vencimento,
        CASE
            WHEN (t.status = 'Concluída'::text) THEN t.data_transferencia
            ELSE NULL::date
        END AS data_efetivacao,
    t.data_transferencia AS data_competencia,
    t.status,
    NULL::uuid AS categoria_id,
    NULL::uuid AS projeto_id,
    t.conta_origem_id AS conta_id,
    NULL::uuid AS centro_custo_id,
    NULL::text[] AS tags,
    t.conta_destino_id AS contraparte_id,
    'conta_destino'::text AS contraparte_tipo,
    NULL::uuid AS cartao_id,
    NULL::uuid AS fatura_id,
    NULL::text AS forma_pagamento,
    NULL::uuid AS grupo_parcela,
    NULL::integer AS parcela_numero,
    NULL::integer AS parcela_total,
    NULL::text AS grupo_tipo,
    NULL::text AS grupo_status,
    NULL::numeric AS grupo_total_original,
    NULL::text AS nota_fiscal,
    t.observacao,
    t.created_by,
    t.updated_by,
    t.created_at,
    t.updated_at,
    t.deleted_at,
    t.conta_destino_id AS transferencia_par_id,
    NULL::text AS categoria_nome,
    NULL::text AS projeto_codigo,
    cd.nome AS contraparte_nome,
    co.nome AS conta_nome,
    false AS is_fatura_payment,
    NULL::boolean AS recorrente,
    NULL::text AS periodicidade,
    NULL::text AS projeto_nome,
    NULL::numeric AS valor_original
   FROM ((transferencias t
     JOIN contas cd ON ((cd.id = t.conta_destino_id)))
     LEFT JOIN contas co ON ((co.id = t.conta_origem_id)))
  WHERE (t.deleted_at IS NULL);

CREATE OR REPLACE FUNCTION public.rpc_lancamentos_criar(p_tipo text, p_linhas jsonb, p_rateios jsonb DEFAULT '[]'::jsonb)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_empresa_id uuid;
  v_ids uuid[];
  v_id uuid;
BEGIN
  IF NOT public.can_view_financeiro() THEN
    RAISE EXCEPTION 'Sem permissão para lançar no financeiro';
  END IF;

  v_empresa_id := public.get_user_empresa_id();
  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Usuário sem empresa';
  END IF;

  IF p_tipo NOT IN ('receita', 'despesa') THEN
    RAISE EXCEPTION 'tipo inválido: %', p_tipo;
  END IF;

  IF jsonb_typeof(p_linhas) <> 'array' OR jsonb_array_length(p_linhas) = 0 THEN
    RAISE EXCEPTION 'Nenhuma linha para gravar';
  END IF;

  IF jsonb_array_length(p_linhas) > 360 THEN
    RAISE EXCEPTION 'Máximo de 360 parcelas por lançamento';
  END IF;

  IF p_tipo = 'receita' THEN
    WITH ins AS (
      INSERT INTO receitas (
        empresa_id, descricao, valor, data_vencimento, data_competencia,
        data_recebimento, status, forma_pagamento, categoria_id, projeto_id,
        conta_id, cliente_id, centro_custo_id, nota_fiscal, observacao, tags,
        grupo_parcela, parcela_numero, parcela_total,
        recorrente, periodicidade
      )
      SELECT
        v_empresa_id, l.descricao, l.valor, l.data_vencimento, l.data_competencia,
        l.data_recebimento, COALESCE(l.status, 'Pendente'::status_financeiro), l.forma_pagamento,
        l.categoria_id, l.projeto_id, l.conta_id, l.cliente_id, l.centro_custo_id,
        l.nota_fiscal, l.observacao, l.tags, l.grupo_parcela, l.parcela_numero, l.parcela_total,
        COALESCE(l.recorrente, false), l.periodicidade
      FROM jsonb_populate_recordset(NULL::public.receitas, p_linhas) l
      RETURNING id
    )
    SELECT array_agg(id) INTO v_ids FROM ins;
  ELSE
    WITH ins AS (
      INSERT INTO despesas (
        empresa_id, descricao, valor, data_vencimento, data_competencia,
        data_pagamento, status, forma_pagamento, categoria_id, projeto_id,
        conta_id, cartao_id, fornecedor_id, centro_custo_id, nota_fiscal,
        observacao, tags, grupo_parcela, parcela_numero, parcela_total,
        recorrente, periodicidade
      )
      SELECT
        v_empresa_id, l.descricao, l.valor, l.data_vencimento, l.data_competencia,
        l.data_pagamento, COALESCE(l.status, 'Pendente'::status_financeiro), l.forma_pagamento,
        l.categoria_id, l.projeto_id, l.conta_id, l.cartao_id, l.fornecedor_id,
        l.centro_custo_id, l.nota_fiscal, l.observacao, l.tags, l.grupo_parcela,
        l.parcela_numero, l.parcela_total, COALESCE(l.recorrente, false), l.periodicidade
      FROM jsonb_populate_recordset(NULL::public.despesas, p_linhas) l
      RETURNING id
    )
    SELECT array_agg(id) INTO v_ids FROM ins;
  END IF;

  IF p_rateios IS NOT NULL AND jsonb_typeof(p_rateios) = 'array' AND jsonb_array_length(p_rateios) > 0 THEN
    FOREACH v_id IN ARRAY v_ids LOOP
      PERFORM public.rpc_lancamento_set_rateio(v_id, p_tipo, p_rateios);
    END LOOP;
  END IF;

  RETURN v_ids;
END;
$function$;

CREATE FUNCTION public.tr_restaurar_valor_original()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.valor := OLD.valor_original;
  NEW.valor_original := NULL;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tr_restaurar_valor_original() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tr_restaurar_valor_original BEFORE UPDATE ON public.receitas FOR EACH ROW
  WHEN (OLD.valor_original IS NOT NULL AND OLD.status = 'Recebido' AND NEW.status IN ('Pendente', 'Atrasado'))
  EXECUTE FUNCTION public.tr_restaurar_valor_original();
CREATE TRIGGER tr_restaurar_valor_original BEFORE UPDATE ON public.despesas FOR EACH ROW
  WHEN (OLD.valor_original IS NOT NULL AND OLD.status = 'Pago' AND NEW.status IN ('Pendente', 'Atrasado'))
  EXECUTE FUNCTION public.tr_restaurar_valor_original();

CREATE OR REPLACE FUNCTION public.rpc_grupo_parcela_quitar_antecipado(p_grupo_id uuid, p_data_pagamento date DEFAULT CURRENT_DATE, p_quantidade integer DEFAULT NULL::integer, p_desconto_total numeric DEFAULT 0, p_conta_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_empresa_id uuid;
  v_tipo text;
  v_afetadas integer := 0;
  v_ids uuid[];
  v_soma numeric;
  v_ultimo uuid;
  v_alvo numeric;
  v_atual numeric;
BEGIN
  IF NOT public.can_view_financeiro() THEN
    RAISE EXCEPTION 'Sem permissão para quitar antecipado';
  END IF;

  v_empresa_id := public.get_user_empresa_id();

  SELECT tipo_lancamento INTO v_tipo
  FROM grupos_parcela WHERE id = p_grupo_id AND empresa_id = v_empresa_id;

  IF v_tipo IS NULL THEN RAISE EXCEPTION 'Grupo não encontrado'; END IF;
  IF p_desconto_total IS NULL THEN p_desconto_total := 0; END IF;
  IF p_desconto_total < 0 THEN RAISE EXCEPTION 'Desconto não pode ser negativo'; END IF;

  IF v_tipo = 'receita' THEN
    SELECT array_agg(id ORDER BY parcela_numero) INTO v_ids FROM (
      SELECT id, parcela_numero FROM receitas
      WHERE grupo_parcela = p_grupo_id AND status::text IN ('Pendente','Atrasado') AND deleted_at IS NULL
      ORDER BY parcela_numero NULLS LAST LIMIT COALESCE(p_quantidade, 9999)
    ) sub;
    IF v_ids IS NULL OR array_length(v_ids,1) = 0 THEN RETURN 0; END IF;

    SELECT COALESCE(SUM(valor),0) INTO v_soma FROM receitas WHERE id = ANY(v_ids);
    IF p_desconto_total >= v_soma THEN
      RAISE EXCEPTION 'Desconto (%) maior ou igual ao saldo em aberto (%)', p_desconto_total, v_soma;
    END IF;
    SELECT id INTO v_ultimo FROM receitas WHERE id = ANY(v_ids) ORDER BY parcela_numero DESC NULLS LAST, id LIMIT 1;

    UPDATE receitas SET
      status = 'Recebido'::status_financeiro,
      data_recebimento = p_data_pagamento,
      conta_id = COALESCE(p_conta_id, conta_id),
      valor_original = CASE WHEN p_desconto_total > 0 THEN COALESCE(valor_original, valor) ELSE valor_original END,
      valor = CASE WHEN p_desconto_total > 0 AND v_soma > 0
                   THEN ROUND(valor * (v_soma - p_desconto_total) / v_soma, 2) ELSE valor END,
      observacao = CASE WHEN p_desconto_total > 0
                   THEN COALESCE(observacao,'') || chr(10) || '[Quitação antecipada — desconto de R$ ' || ROUND(p_desconto_total,2)::text || ' rateado]'
                   ELSE observacao END,
      updated_by = auth.uid(), updated_at = now()
    WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_afetadas = ROW_COUNT;

    IF p_desconto_total > 0 AND v_soma > 0 THEN
      v_alvo := ROUND(v_soma - p_desconto_total, 2);
      SELECT COALESCE(SUM(valor),0) INTO v_atual FROM receitas WHERE id = ANY(v_ids);
      IF v_atual <> v_alvo THEN UPDATE receitas SET valor = valor + (v_alvo - v_atual) WHERE id = v_ultimo; END IF;
    END IF;
  ELSE
    SELECT array_agg(id ORDER BY parcela_numero) INTO v_ids FROM (
      SELECT id, parcela_numero FROM despesas
      WHERE grupo_parcela = p_grupo_id AND status::text IN ('Pendente','Atrasado') AND deleted_at IS NULL
      ORDER BY parcela_numero NULLS LAST LIMIT COALESCE(p_quantidade, 9999)
    ) sub;
    IF v_ids IS NULL OR array_length(v_ids,1) = 0 THEN RETURN 0; END IF;

    SELECT COALESCE(SUM(valor),0) INTO v_soma FROM despesas WHERE id = ANY(v_ids);
    IF p_desconto_total >= v_soma THEN
      RAISE EXCEPTION 'Desconto (%) maior ou igual ao saldo em aberto (%)', p_desconto_total, v_soma;
    END IF;
    SELECT id INTO v_ultimo FROM despesas WHERE id = ANY(v_ids) ORDER BY parcela_numero DESC NULLS LAST, id LIMIT 1;

    UPDATE despesas SET
      status = 'Pago'::status_financeiro,
      data_pagamento = p_data_pagamento,
      conta_id = CASE WHEN cartao_id IS NOT NULL THEN conta_id ELSE COALESCE(p_conta_id, conta_id) END,
      valor_original = CASE WHEN p_desconto_total > 0 THEN COALESCE(valor_original, valor) ELSE valor_original END,
      valor = CASE WHEN p_desconto_total > 0 AND v_soma > 0
                   THEN ROUND(valor * (v_soma - p_desconto_total) / v_soma, 2) ELSE valor END,
      observacao = CASE WHEN p_desconto_total > 0
                   THEN COALESCE(observacao,'') || chr(10) || '[Quitação antecipada — desconto de R$ ' || ROUND(p_desconto_total,2)::text || ' rateado]'
                   ELSE observacao END,
      updated_by = auth.uid(), updated_at = now()
    WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_afetadas = ROW_COUNT;

    IF p_desconto_total > 0 AND v_soma > 0 THEN
      v_alvo := ROUND(v_soma - p_desconto_total, 2);
      SELECT COALESCE(SUM(valor),0) INTO v_atual FROM despesas WHERE id = ANY(v_ids);
      IF v_atual <> v_alvo THEN UPDATE despesas SET valor = valor + (v_alvo - v_atual) WHERE id = v_ultimo; END IF;
    END IF;
  END IF;

  RETURN v_afetadas;
END;
$function$;

CREATE FUNCTION public._meses_da_recorrencia(p_periodicidade text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE p_periodicidade WHEN 'trimestral' THEN 3 WHEN 'semestral' THEN 6 WHEN 'anual' THEN 12 ELSE 1 END;
$$;

CREATE FUNCTION public._gerar_recorrencias(p_empresa uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ate date := (now() AT TIME ZONE 'America/Sao_Paulo')::date + 60;
  v record;
  v_atual uuid;
  v_novo uuid;
  v_data date;
  v_comp date;
  v_dia integer;
  v_passo integer;
  v_total integer := 0;
BEGIN
  FOR v IN
    SELECT x.*, COALESCE(raiz.data_vencimento, x.data_vencimento) AS data_raiz
    FROM despesas x
    LEFT JOIN despesas raiz ON raiz.id = x.despesa_pai_id
    JOIN empresas e ON e.id = x.empresa_id
    WHERE x.recorrente AND x.deleted_at IS NULL AND x.grupo_parcela IS NULL AND x.status <> 'Cancelado'
      AND (p_empresa IS NULL OR x.empresa_id = p_empresa)
      AND x.data_vencimento <= v_ate
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL AND NOT public.empresa_assinatura_suspensa(e.id)
    FOR UPDATE OF x SKIP LOCKED
  LOOP
    v_atual := v.id;
    v_data := v.data_vencimento;
    v_comp := v.data_competencia;
    v_passo := public._meses_da_recorrencia(v.periodicidade);
    -- Dia 31 vira 28 em fevereiro e volta a 31 em março: o dia vem do primeiro lançamento da série.
    v_dia := CASE WHEN v_data = public._dia_no_mes(v_data, extract(day FROM v.data_raiz)::int)
                  THEN extract(day FROM v.data_raiz)::int ELSE extract(day FROM v_data)::int END;
    WHILE v_data <= v_ate LOOP
      v_data := public._dia_no_mes((date_trunc('month', v_data) + make_interval(months => v_passo))::date, v_dia);
      v_comp := (v_comp + make_interval(months => v_passo))::date;
      INSERT INTO despesas (empresa_id, descricao, valor, data_vencimento, data_competencia, status, projeto_id, fornecedor_id,
        categoria_id, conta_id, centro_custo_id, forma_pagamento, observacao, tags, recorrente, periodicidade, despesa_pai_id, cartao_id)
      VALUES (v.empresa_id, v.descricao, COALESCE(v.valor_original, v.valor), v_data, v_comp, 'Pendente', v.projeto_id, v.fornecedor_id,
        v.categoria_id, v.conta_id, v.centro_custo_id, v.forma_pagamento, v.observacao, v.tags, true, v.periodicidade,
        COALESCE(v.despesa_pai_id, v.id), v.cartao_id)
      RETURNING id INTO v_novo;
      INSERT INTO lancamento_rateios (empresa_id, lancamento_id, tipo_lancamento, centro_custo_id, percentual, valor)
      SELECT empresa_id, v_novo, tipo_lancamento, centro_custo_id, percentual, valor
      FROM lancamento_rateios WHERE lancamento_id = v.id;
      UPDATE despesas SET recorrente = false WHERE id = v_atual;
      v_atual := v_novo;
      v_total := v_total + 1;
    END LOOP;
  END LOOP;

  FOR v IN
    SELECT x.*, COALESCE(raiz.data_vencimento, x.data_vencimento) AS data_raiz
    FROM receitas x
    LEFT JOIN receitas raiz ON raiz.id = x.receita_pai_id
    JOIN empresas e ON e.id = x.empresa_id
    WHERE x.recorrente AND x.deleted_at IS NULL AND x.grupo_parcela IS NULL AND x.status <> 'Cancelado'
      AND (p_empresa IS NULL OR x.empresa_id = p_empresa)
      AND x.data_vencimento <= v_ate
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL AND NOT public.empresa_assinatura_suspensa(e.id)
    FOR UPDATE OF x SKIP LOCKED
  LOOP
    v_atual := v.id;
    v_data := v.data_vencimento;
    v_comp := v.data_competencia;
    v_passo := public._meses_da_recorrencia(v.periodicidade);
    -- Dia 31 vira 28 em fevereiro e volta a 31 em março: o dia vem do primeiro lançamento da série.
    v_dia := CASE WHEN v_data = public._dia_no_mes(v_data, extract(day FROM v.data_raiz)::int)
                  THEN extract(day FROM v.data_raiz)::int ELSE extract(day FROM v_data)::int END;
    WHILE v_data <= v_ate LOOP
      v_data := public._dia_no_mes((date_trunc('month', v_data) + make_interval(months => v_passo))::date, v_dia);
      v_comp := (v_comp + make_interval(months => v_passo))::date;
      INSERT INTO receitas (empresa_id, descricao, valor, data_vencimento, data_competencia, status, projeto_id, cliente_id,
        categoria_id, conta_id, centro_custo_id, forma_pagamento, observacao, tags, recorrente, periodicidade, receita_pai_id)
      VALUES (v.empresa_id, v.descricao, COALESCE(v.valor_original, v.valor), v_data, v_comp, 'Pendente', v.projeto_id, v.cliente_id,
        v.categoria_id, v.conta_id, v.centro_custo_id, v.forma_pagamento, v.observacao, v.tags, true, v.periodicidade,
        COALESCE(v.receita_pai_id, v.id))
      RETURNING id INTO v_novo;
      INSERT INTO lancamento_rateios (empresa_id, lancamento_id, tipo_lancamento, centro_custo_id, percentual, valor)
      SELECT empresa_id, v_novo, tipo_lancamento, centro_custo_id, percentual, valor
      FROM lancamento_rateios WHERE lancamento_id = v.id;
      UPDATE receitas SET recorrente = false WHERE id = v_atual;
      v_atual := v_novo;
      v_total := v_total + 1;
    END LOOP;
  END LOOP;
  RETURN v_total;
END;
$$;
REVOKE ALL ON FUNCTION public._meses_da_recorrencia(text), public._gerar_recorrencias(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._meses_da_recorrencia(text), public._gerar_recorrencias(uuid) TO service_role;

-- A tela chama ao salvar, para as próximas ocorrências aparecerem na hora. Só a própria empresa.
CREATE OR REPLACE FUNCTION public.rpc_gerar_despesas_recorrentes()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.can_view_financeiro() OR public.get_user_empresa_id() IS NULL THEN
    RAISE EXCEPTION 'Sem acesso ao financeiro' USING ERRCODE = '42501';
  END IF;
  RETURN public._gerar_recorrencias(public.get_user_empresa_id());
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'lancamentos-recorrentes-daily') THEN
      PERFORM cron.unschedule('lancamentos-recorrentes-daily');
    END IF;
    PERFORM cron.schedule('lancamentos-recorrentes-daily', '20 6 * * *', 'SELECT public._gerar_recorrencias();');
  END IF;
END;
$$;
