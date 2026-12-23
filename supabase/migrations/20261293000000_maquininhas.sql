-- SPEC 212: maquininhas de cartão.
--
-- A receita guarda o valor cheio, a maquininha e a taxa do dia da venda (mudar a taxa no cadastro não
-- mexe no que já foi vendido). A taxa vira uma despesa ligada à receita, criada e mantida por gatilho:
-- assim todo caminho que cria, recebe, desfaz, concilia ou exclui a receita leva a taxa junto.

CREATE TABLE public.maquininhas (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id    uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome          text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 80),
  conta_id      uuid REFERENCES public.contas(id) ON DELETE SET NULL,
  taxa_debito   numeric(5,2) NOT NULL DEFAULT 0 CHECK (taxa_debito >= 0 AND taxa_debito < 100),
  dias_debito   smallint NOT NULL DEFAULT 1 CHECK (dias_debito BETWEEN 0 AND 60),
  -- Taxa por número de parcelas: {"1": 3.5, "2": 4.9}. Vale a maior faixa que não passa do número.
  taxas_credito jsonb NOT NULL DEFAULT '{"1": 0}'::jsonb CHECK (jsonb_typeof(taxas_credito) = 'object'),
  dias_credito  smallint NOT NULL DEFAULT 30 CHECK (dias_credito BETWEEN 0 AND 60),
  recebimento   text NOT NULL DEFAULT 'mes_a_mes' CHECK (recebimento IN ('de_uma_vez', 'mes_a_mes')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);
CREATE INDEX idx_maquininhas_empresa ON public.maquininhas (empresa_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_maquininhas_conta ON public.maquininhas (conta_id);
COMMENT ON TABLE public.maquininhas IS 'SPEC 212. Taxas, prazo e conta de recebimento de cada maquininha. Também alimenta a calculadora de margem das propostas.';
COMMENT ON COLUMN public.maquininhas.recebimento IS 'Venda parcelada: cai tudo de uma vez ou uma parcela a cada 30 dias.';

ALTER TABLE public.maquininhas ENABLE ROW LEVEL SECURITY;
-- Sem filtro de deleted_at: a exclusão é um UPDATE comum e o histórico continua mostrando o nome.
CREATE POLICY maquininhas_select ON public.maquininhas FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro()));
CREATE POLICY maquininhas_insert ON public.maquininhas FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro())
    AND (conta_id IS NULL OR EXISTS (SELECT 1 FROM public.contas c WHERE c.id = conta_id AND c.empresa_id = maquininhas.empresa_id)));
CREATE POLICY maquininhas_update ON public.maquininhas FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro()))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro())
    AND (deleted_at IS NOT NULL OR conta_id IS NULL
      OR EXISTS (SELECT 1 FROM public.contas c WHERE c.id = conta_id AND c.empresa_id = maquininhas.empresa_id)));
REVOKE ALL ON public.maquininhas FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.maquininhas TO authenticated;
GRANT ALL ON public.maquininhas TO service_role;
CREATE TRIGGER tr_audit_maquininhas BEFORE INSERT OR UPDATE ON public.maquininhas
  FOR EACH ROW EXECUTE FUNCTION public.handle_record_audit();
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.maquininhas
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();

ALTER TABLE public.receitas
  ADD COLUMN maquininha_id uuid REFERENCES public.maquininhas(id) ON DELETE SET NULL,
  ADD COLUMN maquininha_parcelas smallint CHECK (maquininha_parcelas BETWEEN 1 AND 60),
  ADD COLUMN maquininha_taxa_pct numeric(5,2) CHECK (maquininha_taxa_pct >= 0 AND maquininha_taxa_pct < 100),
  ADD COLUMN taxa_maquininha numeric GENERATED ALWAYS AS (round(valor * maquininha_taxa_pct / 100, 2)) STORED;
ALTER TABLE public.despesas
  ADD COLUMN taxa_de_receita_id uuid REFERENCES public.receitas(id) ON DELETE SET NULL;
CREATE INDEX idx_receitas_maquininha ON public.receitas (maquininha_id) WHERE maquininha_id IS NOT NULL;
CREATE UNIQUE INDEX uq_despesas_taxa_de_receita ON public.despesas (taxa_de_receita_id);
COMMENT ON COLUMN public.receitas.maquininha_parcelas IS 'SPEC 212. Em quantas vezes o cliente pagou no cartão.';
COMMENT ON COLUMN public.receitas.maquininha_taxa_pct IS 'SPEC 212. Taxa no dia da venda.';
COMMENT ON COLUMN public.receitas.taxa_maquininha IS 'SPEC 212. Taxa em reais: o que cai no banco é valor menos isto.';
COMMENT ON COLUMN public.despesas.taxa_de_receita_id IS 'SPEC 212. Esta despesa é a taxa da maquininha da receita apontada. Mantida por gatilho.';

-- ---------------------------------------------------------------------------
-- A taxa acompanha a receita
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.tr_maquininha_na_receita()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Recebimento parcial e próxima da recorrência nascem com a maquininha do lançamento de origem.
  IF TG_OP = 'INSERT' AND NEW.maquininha_id IS NULL AND COALESCE(NEW.baixa_de_id, NEW.receita_pai_id) IS NOT NULL THEN
    SELECT r.maquininha_id, r.maquininha_parcelas, r.maquininha_taxa_pct
      INTO NEW.maquininha_id, NEW.maquininha_parcelas, NEW.maquininha_taxa_pct
    FROM public.receitas r WHERE r.id = COALESCE(NEW.baixa_de_id, NEW.receita_pai_id) AND r.empresa_id = NEW.empresa_id;
  END IF;
  IF NEW.maquininha_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.maquininhas m WHERE m.id = NEW.maquininha_id AND m.empresa_id = NEW.empresa_id) THEN
    RAISE EXCEPTION 'maquininha não encontrada' USING ERRCODE = 'P0002';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tr_maquininha_na_receita() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tr_maquininha_na_receita BEFORE INSERT OR UPDATE OF maquininha_id ON public.receitas
  FOR EACH ROW EXECUTE FUNCTION public.tr_maquininha_na_receita();

CREATE FUNCTION public.tr_taxa_acompanha_receita()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_categoria uuid;
BEGIN
  IF NEW.deleted_at IS NOT NULL OR NEW.status = 'Cancelado' OR COALESCE(NEW.taxa_maquininha, 0) <= 0 THEN
    UPDATE public.despesas SET deleted_at = now() WHERE taxa_de_receita_id = NEW.id AND deleted_at IS NULL;
    RETURN NULL;
  END IF;

  UPDATE public.despesas SET
    descricao = 'Taxa do cartão: ' || NEW.descricao, valor = NEW.taxa_maquininha,
    data_vencimento = NEW.data_vencimento, data_competencia = NEW.data_competencia,
    data_pagamento = NEW.data_recebimento,
    status = CASE WHEN NEW.status = 'Recebido' THEN 'Pago'::public.status_financeiro ELSE NEW.status END,
    conta_id = NEW.conta_id, projeto_id = NEW.projeto_id, centro_custo_id = NEW.centro_custo_id, deleted_at = NULL
  WHERE taxa_de_receita_id = NEW.id;
  IF FOUND THEN
    RETURN NULL;
  END IF;

  -- Usa a categoria de taxas que a empresa já tem; sem nenhuma, cria.
  SELECT c.id INTO v_categoria FROM public.categorias_financeiras c
  WHERE c.empresa_id = NEW.empresa_id AND c.tipo = 'Despesa' AND c.deleted_at IS NULL
    AND (c.nome ILIKE '%maquininha%' OR c.nome ILIKE 'taxa%cart%')
  ORDER BY c.created_at, c.id LIMIT 1;
  IF v_categoria IS NULL THEN
    INSERT INTO public.categorias_financeiras (empresa_id, nome, tipo)
    VALUES (NEW.empresa_id, 'Taxas de cartão', 'Despesa') RETURNING id INTO v_categoria;
  END IF;
  INSERT INTO public.despesas (empresa_id, descricao, valor, data_vencimento, data_competencia, data_pagamento, status,
    conta_id, projeto_id, centro_custo_id, categoria_id, taxa_de_receita_id)
  VALUES (NEW.empresa_id, 'Taxa do cartão: ' || NEW.descricao, NEW.taxa_maquininha, NEW.data_vencimento,
    NEW.data_competencia, NEW.data_recebimento,
    CASE WHEN NEW.status = 'Recebido' THEN 'Pago'::public.status_financeiro ELSE NEW.status END,
    NEW.conta_id, NEW.projeto_id, NEW.centro_custo_id, v_categoria, NEW.id);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tr_taxa_acompanha_receita() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tr_taxa_nasce_com_receita AFTER INSERT ON public.receitas FOR EACH ROW
  WHEN (NEW.taxa_maquininha > 0) EXECUTE FUNCTION public.tr_taxa_acompanha_receita();
CREATE TRIGGER tr_taxa_acompanha_receita AFTER UPDATE ON public.receitas FOR EACH ROW
  WHEN (OLD.taxa_maquininha > 0 OR NEW.taxa_maquininha > 0) EXECUTE FUNCTION public.tr_taxa_acompanha_receita();

-- Mexer só na taxa deixaria as duas diferentes. Categoria e observação continuam livres.
CREATE FUNCTION public.tr_taxa_muda_pela_receita()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  -- Profundidade 1 = a própria despesa foi editada. O gatilho da receita chega aqui na 2.
  IF pg_trigger_depth() = 1 AND (
    (NEW.valor, NEW.data_vencimento, NEW.data_pagamento, NEW.conta_id, NEW.deleted_at, NEW.taxa_de_receita_id)
      IS DISTINCT FROM (OLD.valor, OLD.data_vencimento, OLD.data_pagamento, OLD.conta_id, OLD.deleted_at, OLD.taxa_de_receita_id)
    OR (NEW.status IS DISTINCT FROM OLD.status
      AND NOT (NEW.status IN ('Pendente', 'Atrasado') AND OLD.status IN ('Pendente', 'Atrasado')))) THEN
    RAISE EXCEPTION 'a taxa do cartão acompanha a venda: mude a receita' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER tr_taxa_muda_pela_receita BEFORE UPDATE ON public.despesas FOR EACH ROW
  WHEN (OLD.taxa_de_receita_id IS NOT NULL) EXECUTE FUNCTION public.tr_taxa_muda_pela_receita();

-- Quem recebe o aviso da venda não precisa de outro para a taxa.
DROP TRIGGER tr_notificar_baixa_despesas ON public.despesas;
CREATE TRIGGER tr_notificar_baixa_despesas AFTER UPDATE OF status ON public.despesas FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'Pago' AND NEW.taxa_de_receita_id IS NULL)
  EXECUTE FUNCTION public._notificar_baixa_financeira();

-- A taxa é descontada pela maquininha: não é conta a pagar que mereça lembrete.
CREATE FUNCTION pg_temp.sub_211(p_def text, p_de text, p_para text, p_vezes integer) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF (length(p_def) - length(replace(p_def, p_de, ''))) / length(p_de) <> p_vezes THEN
    RAISE EXCEPTION 'SPEC 212: trecho não encontrado %x: %', p_vezes, p_de;
  END IF;
  RETURN replace(p_def, p_de, p_para);
END;
$$;
DO $troca$
BEGIN
  EXECUTE pg_temp.sub_211(pg_get_functiondef('public.gerar_notificacoes_ambient()'::regprocedure),
    $x$d.status = 'Pendente' AND d.is_fatura_payment = false$x$,
    $x$d.status = 'Pendente' AND d.is_fatura_payment = false AND d.taxa_de_receita_id IS NULL$x$, 2);
  EXECUTE pg_temp.sub_211(pg_get_functiondef('public.agente_pendencias_detectar(uuid)'::regprocedure),
    $x$WHERE d.deleted_at IS NULL AND d.is_fatura_payment = false$x$,
    $x$WHERE d.deleted_at IS NULL AND d.is_fatura_payment = false AND d.taxa_de_receita_id IS NULL$x$, 2);
END;
$troca$;

-- ---------------------------------------------------------------------------
-- Leitura e criação
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.lancamentos WITH (security_invoker = true) AS
 SELECT r.id,
    r.empresa_id,
    'receita'::text AS tipo,
    r.descricao,
    r.valor,
    r.data_vencimento,
    r.data_recebimento AS data_efetivacao,
    r.data_competencia,
    r.status::text AS status,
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
    r.valor_original,
    r.baixa_de_id,
    r.juros,
    r.multa,
    r.desconto,
    r.maquininha_id,
    mq.nome AS maquininha_nome,
    r.maquininha_parcelas,
    r.maquininha_taxa_pct,
    r.taxa_maquininha,
    NULL::uuid AS taxa_de_receita_id
   FROM receitas r
     LEFT JOIN grupos_parcela gp ON gp.id = r.grupo_parcela
     LEFT JOIN categorias_financeiras cat ON cat.id = r.categoria_id
     LEFT JOIN projetos pj ON pj.id = r.projeto_id
     LEFT JOIN clientes cl ON cl.id = r.cliente_id
     LEFT JOIN contas co ON co.id = r.conta_id
     LEFT JOIN maquininhas mq ON mq.id = r.maquininha_id
  WHERE r.deleted_at IS NULL
UNION ALL
 SELECT d.id,
    d.empresa_id,
    'despesa'::text AS tipo,
    d.descricao,
    d.valor,
    d.data_vencimento,
    d.data_pagamento AS data_efetivacao,
    d.data_competencia,
    d.status::text AS status,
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
    d.valor_original,
    d.baixa_de_id,
    d.juros,
    d.multa,
    d.desconto,
    NULL::uuid AS maquininha_id,
    NULL::text AS maquininha_nome,
    NULL::smallint AS maquininha_parcelas,
    NULL::numeric AS maquininha_taxa_pct,
    NULL::numeric AS taxa_maquininha,
    d.taxa_de_receita_id
   FROM despesas d
     LEFT JOIN grupos_parcela gp ON gp.id = d.grupo_parcela
     LEFT JOIN categorias_financeiras cat ON cat.id = d.categoria_id
     LEFT JOIN projetos pj ON pj.id = d.projeto_id
     LEFT JOIN fornecedores fo ON fo.id = d.fornecedor_id
     LEFT JOIN contas co ON co.id = d.conta_id
  WHERE d.deleted_at IS NULL
UNION ALL
 SELECT t.id,
    t.empresa_id,
    'transferencia'::text AS tipo,
    COALESCE(t.descricao, 'Transferência → '::text || cd.nome) AS descricao,
    t.valor,
    t.data_transferencia AS data_vencimento,
        CASE
            WHEN t.status = 'Concluída'::text THEN t.data_transferencia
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
    NULL::numeric AS valor_original,
    NULL::uuid AS baixa_de_id,
    NULL::numeric AS juros,
    NULL::numeric AS multa,
    NULL::numeric AS desconto,
    NULL::uuid AS maquininha_id,
    NULL::text AS maquininha_nome,
    NULL::smallint AS maquininha_parcelas,
    NULL::numeric AS maquininha_taxa_pct,
    NULL::numeric AS taxa_maquininha,
    NULL::uuid AS taxa_de_receita_id
   FROM transferencias t
     JOIN contas cd ON cd.id = t.conta_destino_id
     LEFT JOIN contas co ON co.id = t.conta_origem_id
  WHERE t.deleted_at IS NULL;

-- Igual à anterior, mais a maquininha na receita.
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
        recorrente, periodicidade, maquininha_id, maquininha_parcelas, maquininha_taxa_pct
      )
      SELECT
        v_empresa_id, l.descricao, l.valor, l.data_vencimento, l.data_competencia,
        l.data_recebimento, COALESCE(l.status, 'Pendente'::status_financeiro), l.forma_pagamento,
        l.categoria_id, l.projeto_id, l.conta_id, l.cliente_id, l.centro_custo_id,
        l.nota_fiscal, l.observacao, l.tags, l.grupo_parcela, l.parcela_numero, l.parcela_total,
        COALESCE(l.recorrente, false), l.periodicidade, l.maquininha_id, l.maquininha_parcelas, l.maquininha_taxa_pct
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

-- ---------------------------------------------------------------------------
-- Conciliação: o banco mostra o valor sem a taxa
-- ---------------------------------------------------------------------------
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
    FROM m JOIN public.receitas r ON r.empresa_id = m.empresa_id AND r.valor - COALESCE(r.taxa_maquininha, 0) = m.valor AND r.deleted_at IS NULL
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
      -- A taxa da maquininha já vem descontada do recebimento.
      AND d.cartao_id IS NULL AND d.taxa_de_receita_id IS NULL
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

DROP FUNCTION public.extrato_buscar_lancamentos(uuid, text);
CREATE FUNCTION public.extrato_buscar_lancamentos(p_movimento uuid, p_busca text DEFAULT NULL)
RETURNS TABLE (tipo text, id uuid, descricao text, valor numeric, data date, em_aberto boolean, projeto text, contraparte text, taxa numeric)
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
  SELECT l.tipo, l.id, l.descricao, l.valor, x.dia, x.aberto, l.projeto_nome, l.contraparte_nome, COALESCE(l.taxa_maquininha, 0)
  FROM public.lancamentos l
  CROSS JOIN LATERAL (SELECT l.status IN ('Pendente', 'Atrasado') AS aberto,
    CASE WHEN l.status IN ('Pendente', 'Atrasado') THEN l.data_vencimento ELSE l.data_efetivacao END AS dia) x
  WHERE l.empresa_id = v_empresa
    AND l.tipo = CASE WHEN v_mov.valor > 0 THEN 'receita' ELSE 'despesa' END
    AND l.cartao_id IS NULL AND l.fatura_id IS NULL AND l.taxa_de_receita_id IS NULL
    AND (x.aberto OR (l.status IN ('Recebido', 'Pago') AND l.data_efetivacao BETWEEN v_mov.data - 3 AND v_mov.data + 3
      AND (l.conta_id = v_mov.conta_id OR l.conta_id IS NULL)))
    AND NOT seguranca.extrato_ja_conciliado(l.tipo, l.id)
    AND (v_busca IS NULL
      OR concat_ws(' ', l.descricao, l.contraparte_nome, l.projeto_nome, l.nota_fiscal) ILIKE '%' || v_busca || '%'
      OR (v_busca ~ '^[0-9][0-9.]*(,[0-9]{0,2})?$'
        AND replace((l.valor - COALESCE(l.taxa_maquininha, 0))::numeric(14,2)::text, '.', ',') LIKE replace(v_busca, '.', '') || '%'))
  ORDER BY (word_similarity(lower(COALESCE(l.contraparte_nome, l.descricao)), lower(v_mov.descricao)) >= 0.5) DESC,
    abs(x.dia - v_mov.data) NULLS LAST, l.id
  LIMIT 40;
END;
$$;
REVOKE ALL ON FUNCTION public.extrato_buscar_lancamentos(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.extrato_buscar_lancamentos(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.extrato_conciliar_varios(p_movimento uuid, p_itens jsonb)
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
    -- Venda no cartão: no banco cai o valor já sem a taxa.
    IF v_tipo = 'receita' THEN
      SELECT v_soma - COALESCE(r.taxa_maquininha, 0) INTO v_soma FROM public.receitas r WHERE r.id = v_baixado;
    END IF;
  END LOOP;

  IF v_soma <> abs(v_mov.valor) THEN
    RAISE EXCEPTION 'a soma dos lançamentos não bate com o valor do extrato' USING ERRCODE = '22023';
  END IF;
  UPDATE public.extrato_movimentos m SET situacao = 'conciliada', alvo_tipo = v_tipo, alvo_id = v_primeiro,
    criou_alvo = false, decidido_por = auth.uid(), decidido_em = now()
  WHERE m.id = v_mov.id;
END;
$$;
