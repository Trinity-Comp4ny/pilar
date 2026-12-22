-- SPEC 204: pagamento parcial, juros, multa e desconto.
--
-- Cada pagamento parcial é um lançamento já pago, ligado ao título por `baixa_de_id`. O título fica
-- com o que falta pagar. Assim saldo, relatórios, cobrança e projeto continuam somando `valor` por
-- `status`, sem saber que existe pagamento parcial.
--
-- Regra que vale sempre no título em aberto: valor_original = valor + soma do que já foi abatido.
-- Quem mantém a conta é o gatilho, então tela, conciliação, exclusão e "desfazer" dão no mesmo.

ALTER TABLE public.receitas
  ADD COLUMN baixa_de_id uuid REFERENCES public.receitas(id) ON DELETE SET NULL,
  ADD COLUMN juros numeric(12,2) NOT NULL DEFAULT 0 CHECK (juros >= 0),
  ADD COLUMN multa numeric(12,2) NOT NULL DEFAULT 0 CHECK (multa >= 0),
  ADD COLUMN desconto numeric(12,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0);
ALTER TABLE public.despesas
  ADD COLUMN baixa_de_id uuid REFERENCES public.despesas(id) ON DELETE SET NULL,
  ADD COLUMN juros numeric(12,2) NOT NULL DEFAULT 0 CHECK (juros >= 0),
  ADD COLUMN multa numeric(12,2) NOT NULL DEFAULT 0 CHECK (multa >= 0),
  ADD COLUMN desconto numeric(12,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0);
CREATE INDEX idx_receitas_baixa_de ON public.receitas (baixa_de_id) WHERE baixa_de_id IS NOT NULL;
CREATE INDEX idx_despesas_baixa_de ON public.despesas (baixa_de_id) WHERE baixa_de_id IS NOT NULL;
COMMENT ON COLUMN public.receitas.baixa_de_id IS 'SPEC 204. Este lançamento é um recebimento parcial do título apontado.';
COMMENT ON COLUMN public.despesas.baixa_de_id IS 'SPEC 204. Este lançamento é um pagamento parcial do título apontado.';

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
    r.desconto
   FROM receitas r
     LEFT JOIN grupos_parcela gp ON gp.id = r.grupo_parcela
     LEFT JOIN categorias_financeiras cat ON cat.id = r.categoria_id
     LEFT JOIN projetos pj ON pj.id = r.projeto_id
     LEFT JOIN clientes cl ON cl.id = r.cliente_id
     LEFT JOIN contas co ON co.id = r.conta_id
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
    d.desconto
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
    NULL::numeric AS desconto
   FROM transferencias t
     JOIN contas cd ON cd.id = t.conta_destino_id
     LEFT JOIN contas co ON co.id = t.conta_origem_id
  WHERE t.deleted_at IS NULL;

-- ---------------------------------------------------------------------------
-- Título e pagamentos sempre batem
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tr_restaurar_valor_original()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_abatido numeric;
BEGIN
  EXECUTE format('SELECT COALESCE(sum(valor - juros - multa + desconto), 0) FROM public.%I
    WHERE baixa_de_id = $1 AND deleted_at IS NULL', TG_TABLE_NAME) INTO v_abatido USING NEW.id;
  -- Pagamento desfeito: volta a dever o que devia antes dele, sem os juros ou o desconto.
  IF OLD.status::text NOT IN ('Pendente', 'Atrasado') AND OLD.valor_original IS NOT NULL THEN
    NEW.valor := OLD.valor_original - v_abatido;
    NEW.juros := 0;
    NEW.multa := 0;
    NEW.desconto := 0;
  END IF;
  NEW.valor_original := CASE WHEN v_abatido > 0 THEN NEW.valor + v_abatido END;
  RETURN NEW;
END;
$$;
DROP TRIGGER tr_restaurar_valor_original ON public.receitas;
CREATE TRIGGER tr_restaurar_valor_original BEFORE UPDATE ON public.receitas FOR EACH ROW
  WHEN (NEW.valor_original IS NOT NULL AND NEW.status IN ('Pendente', 'Atrasado'))
  EXECUTE FUNCTION public.tr_restaurar_valor_original();
DROP TRIGGER tr_restaurar_valor_original ON public.despesas;
CREATE TRIGGER tr_restaurar_valor_original BEFORE UPDATE ON public.despesas FOR EACH ROW
  WHEN (NEW.valor_original IS NOT NULL AND NEW.status IN ('Pendente', 'Atrasado'))
  EXECUTE FUNCTION public.tr_restaurar_valor_original();

-- Pagamento parcial que entra, sai (excluído) ou volta (desfazer) mexe no que falta do título.
CREATE FUNCTION public.tr_baixa_parcial_no_titulo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_principal numeric := NEW.valor - NEW.juros - NEW.multa + NEW.desconto;
  v_volta boolean := NEW.deleted_at IS NOT NULL;
  v_status text;
  v_valor numeric;
BEGIN
  EXECUTE format('SELECT status::text, valor FROM public.%I
    WHERE id = $1 AND empresa_id = $2 AND deleted_at IS NULL FOR UPDATE', TG_TABLE_NAME)
    INTO v_status, v_valor USING NEW.baixa_de_id, NEW.empresa_id;
  -- Título excluído ou renegociado: o dinheiro que já se moveu continua registrado, sem saldo a ajustar.
  IF v_status IS NULL OR (v_volta AND v_status = 'Cancelado') THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'lançamento não encontrado' USING ERRCODE = 'P0002';
    END IF;
    RETURN NULL;
  END IF;
  IF v_status NOT IN ('Pendente', 'Atrasado') THEN
    RAISE EXCEPTION 'este lançamento já foi quitado: volte o último pagamento para pendente primeiro' USING ERRCODE = '55000';
  END IF;
  IF NOT v_volta AND (v_principal <= 0 OR v_principal >= v_valor) THEN
    RAISE EXCEPTION 'o pagamento parcial precisa ser menor do que falta pagar' USING ERRCODE = '22023';
  END IF;
  v_valor := v_valor + CASE WHEN v_volta THEN v_principal ELSE -v_principal END;
  EXECUTE format('UPDATE public.%I SET valor = $1, valor_original = COALESCE(valor_original, valor) WHERE id = $2', TG_TABLE_NAME)
    USING v_valor, NEW.baixa_de_id;
  UPDATE public.lancamento_rateios SET valor = round(percentual * v_valor / 100, 2)
  WHERE lancamento_id = NEW.baixa_de_id AND valor IS NOT NULL;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tr_baixa_parcial_no_titulo() FROM PUBLIC, anon, authenticated;

-- O pagamento parcial não muda de valor nem de situação: para voltar atrás, exclui-se.
CREATE FUNCTION public.tr_baixa_parcial_fixa()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  RAISE EXCEPTION 'pagamento parcial não muda de valor nem de situação: exclua e registre de novo' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER tr_baixa_parcial_entra AFTER INSERT ON public.receitas FOR EACH ROW
  WHEN (NEW.baixa_de_id IS NOT NULL) EXECUTE FUNCTION public.tr_baixa_parcial_no_titulo();
CREATE TRIGGER tr_baixa_parcial_sai AFTER UPDATE OF deleted_at ON public.receitas FOR EACH ROW
  WHEN (NEW.baixa_de_id IS NOT NULL AND (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL))
  EXECUTE FUNCTION public.tr_baixa_parcial_no_titulo();
CREATE TRIGGER tr_baixa_parcial_fixa BEFORE UPDATE ON public.receitas FOR EACH ROW
  WHEN (OLD.baixa_de_id IS NOT NULL AND NEW.baixa_de_id IS NOT NULL AND (NEW.baixa_de_id <> OLD.baixa_de_id
    OR (NEW.valor, NEW.juros, NEW.multa, NEW.desconto) <> (OLD.valor, OLD.juros, OLD.multa, OLD.desconto)
    OR NEW.status IS DISTINCT FROM OLD.status))
  EXECUTE FUNCTION public.tr_baixa_parcial_fixa();
CREATE TRIGGER tr_notificar_baixa_parcial_receitas AFTER INSERT ON public.receitas FOR EACH ROW
  WHEN (NEW.baixa_de_id IS NOT NULL) EXECUTE FUNCTION public._notificar_baixa_financeira();

CREATE TRIGGER tr_baixa_parcial_entra AFTER INSERT ON public.despesas FOR EACH ROW
  WHEN (NEW.baixa_de_id IS NOT NULL) EXECUTE FUNCTION public.tr_baixa_parcial_no_titulo();
CREATE TRIGGER tr_baixa_parcial_sai AFTER UPDATE OF deleted_at ON public.despesas FOR EACH ROW
  WHEN (NEW.baixa_de_id IS NOT NULL AND (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL))
  EXECUTE FUNCTION public.tr_baixa_parcial_no_titulo();
CREATE TRIGGER tr_baixa_parcial_fixa BEFORE UPDATE ON public.despesas FOR EACH ROW
  WHEN (OLD.baixa_de_id IS NOT NULL AND NEW.baixa_de_id IS NOT NULL AND (NEW.baixa_de_id <> OLD.baixa_de_id
    OR (NEW.valor, NEW.juros, NEW.multa, NEW.desconto) <> (OLD.valor, OLD.juros, OLD.multa, OLD.desconto)
    OR NEW.status IS DISTINCT FROM OLD.status))
  EXECUTE FUNCTION public.tr_baixa_parcial_fixa();
CREATE TRIGGER tr_notificar_baixa_parcial_despesas AFTER INSERT ON public.despesas FOR EACH ROW
  WHEN (NEW.baixa_de_id IS NOT NULL) EXECUTE FUNCTION public._notificar_baixa_financeira();

-- ---------------------------------------------------------------------------
-- Registrar pagamento ou recebimento
-- ---------------------------------------------------------------------------
-- p_principal é quanto da dívida está sendo pago. O que se move na conta é
-- principal + juros + multa - desconto. Devolve o lançamento que ficou pago: o próprio título quando
-- quita, o pagamento parcial quando sobra.
CREATE FUNCTION public.rpc_registrar_pagamento(
  p_tipo text, p_id uuid, p_data date, p_principal numeric, p_conta uuid,
  p_juros numeric DEFAULT 0, p_multa numeric DEFAULT 0, p_desconto numeric DEFAULT 0,
  p_saldo numeric DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_receita boolean := p_tipo = 'receita';
  v_tabela text := CASE WHEN v_receita THEN 'receitas' ELSE 'despesas' END;
  v_col_data text := CASE WHEN v_receita THEN 'data_recebimento' ELSE 'data_pagamento' END;
  v_col_quem text := CASE WHEN v_receita THEN 'cliente_id' ELSE 'fornecedor_id' END;
  v_pago text := CASE WHEN v_receita THEN 'Recebido' ELSE 'Pago' END;
  v_status text;
  v_valor numeric;
  v_no_cartao boolean;
  v_movido numeric;
  v_novo uuid;
BEGIN
  IF v_empresa IS NULL OR NOT COALESCE(public.can_view_financeiro(), false) THEN
    RAISE EXCEPTION 'sem acesso ao financeiro' USING ERRCODE = '42501';
  END IF;
  IF p_tipo IS NULL OR p_tipo NOT IN ('receita', 'despesa') THEN
    RAISE EXCEPTION 'tipo inválido' USING ERRCODE = '22023';
  END IF;
  p_principal := round(p_principal, 2);
  p_juros := round(COALESCE(p_juros, 0), 2);
  p_multa := round(COALESCE(p_multa, 0), 2);
  p_desconto := round(COALESCE(p_desconto, 0), 2);
  v_movido := p_principal + p_juros + p_multa - p_desconto;
  IF p_data IS NULL OR p_principal IS NULL OR p_principal <= 0 OR LEAST(p_juros, p_multa, p_desconto) < 0 OR v_movido <= 0 THEN
    RAISE EXCEPTION 'confira a data e os valores do pagamento' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contas c WHERE c.id = p_conta AND c.empresa_id = v_empresa AND c.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'conta não encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_receita THEN
    SELECT status::text, valor, false INTO v_status, v_valor, v_no_cartao FROM public.receitas
    WHERE id = p_id AND empresa_id = v_empresa AND deleted_at IS NULL FOR UPDATE;
  ELSE
    SELECT status::text, valor, cartao_id IS NOT NULL OR fatura_id IS NOT NULL INTO v_status, v_valor, v_no_cartao FROM public.despesas
    WHERE id = p_id AND empresa_id = v_empresa AND deleted_at IS NULL FOR UPDATE;
  END IF;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'lançamento não encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF v_no_cartao THEN
    RAISE EXCEPTION 'compra no cartão se paga pela fatura' USING ERRCODE = '55000';
  END IF;
  -- p_saldo é o que a pessoa viu na tela: clique duplo ou dois usuários não pagam duas vezes.
  IF v_status NOT IN ('Pendente', 'Atrasado') OR v_valor <> COALESCE(p_saldo, v_valor) THEN
    RAISE EXCEPTION 'este lançamento mudou: atualize a tela e confira' USING ERRCODE = '55000';
  END IF;
  IF p_principal > v_valor THEN
    RAISE EXCEPTION 'o valor é maior do que falta pagar' USING ERRCODE = '22023';
  END IF;

  IF p_principal = v_valor THEN
    EXECUTE format('UPDATE public.%I SET status = %L, %I = $1, conta_id = $2, juros = $3, multa = $4, desconto = $5, valor = $6,
      valor_original = CASE WHEN $6 <> valor THEN COALESCE(valor_original, valor) ELSE valor_original END WHERE id = $7',
      v_tabela, v_pago, v_col_data) USING p_data, p_conta, p_juros, p_multa, p_desconto, v_movido, p_id;
    RETURN p_id;
  END IF;

  -- Sem a nota fiscal (é do título) e sem recorrência (quem repete é o título).
  EXECUTE format('INSERT INTO public.%1$I (empresa_id, descricao, valor, data_vencimento, data_competencia, status, %2$I, conta_id,
      projeto_id, %3$I, categoria_id, centro_custo_id, forma_pagamento, tags, grupo_parcela, parcela_numero, parcela_total,
      juros, multa, desconto, baixa_de_id)
    SELECT empresa_id, descricao, $1, data_vencimento, data_competencia, %4$L, $2, $3,
      projeto_id, %3$I, categoria_id, centro_custo_id, forma_pagamento, tags, grupo_parcela, parcela_numero, parcela_total,
      $4, $5, $6, id
    FROM public.%1$I WHERE id = $7 RETURNING id', v_tabela, v_col_data, v_col_quem, v_pago)
    INTO v_novo USING v_movido, p_data, p_conta, p_juros, p_multa, p_desconto, p_id;
  INSERT INTO public.lancamento_rateios (empresa_id, lancamento_id, tipo_lancamento, centro_custo_id, percentual, valor)
  SELECT empresa_id, v_novo, tipo_lancamento, centro_custo_id, percentual, round(percentual * v_movido / 100, 2)
  FROM public.lancamento_rateios WHERE lancamento_id = p_id AND tipo_lancamento = p_tipo;
  RETURN v_novo;
END;
$$;
REVOKE ALL ON FUNCTION public.rpc_registrar_pagamento(text, uuid, date, numeric, uuid, numeric, numeric, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_registrar_pagamento(text, uuid, date, numeric, uuid, numeric, numeric, numeric, numeric) TO authenticated;

-- Pagamento parcial soma no total pago, mas não conta como mais uma parcela.
CREATE OR REPLACE FUNCTION public.get_grupos_parcela_resumo(p_grupo_ids uuid[])
 RETURNS TABLE(grupo_parcela uuid, total_original numeric, total_pago numeric, saldo numeric, pagas integer, total_parcelas integer, proxima_venc date, proxima_valor numeric, status text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH parcelas AS (
    SELECT
      l.grupo_parcela,
      l.valor,
      l.data_vencimento,
      l.status,
      (l.baixa_de_id IS NOT NULL) AS parcial,
      (l.status IN ('Recebido','Recebida','Pago','Concluída')) AS paga
    FROM public.lancamentos l
    WHERE l.grupo_parcela = ANY(p_grupo_ids)
      AND l.deleted_at IS NULL
      AND l.status <> 'Cancelado'
  ),
  agg AS (
    SELECT
      p.grupo_parcela,
      SUM(p.valor)                                   AS total_original,
      COALESCE(SUM(p.valor) FILTER (WHERE p.paga), 0) AS total_pago,
      COUNT(*) FILTER (WHERE p.paga AND NOT p.parcial) AS pagas,
      COUNT(*) FILTER (WHERE NOT p.parcial)          AS total_parcelas
    FROM parcelas p
    GROUP BY p.grupo_parcela
  ),
  prox AS (
    SELECT DISTINCT ON (p.grupo_parcela)
      p.grupo_parcela, p.data_vencimento AS proxima_venc, p.valor AS proxima_valor
    FROM parcelas p
    WHERE NOT p.paga
    ORDER BY p.grupo_parcela, p.data_vencimento ASC NULLS LAST
  )
  SELECT
    a.grupo_parcela,
    a.total_original,
    a.total_pago,
    a.total_original - a.total_pago AS saldo,
    a.pagas::int,
    a.total_parcelas::int,
    x.proxima_venc,
    x.proxima_valor,
    CASE
      WHEN a.total_pago = 0 THEN 'aberto'
      WHEN a.pagas < a.total_parcelas THEN 'parcial'
      ELSE 'quitado'
    END AS status
  FROM agg a
  LEFT JOIN prox x ON x.grupo_parcela = a.grupo_parcela;
$function$;

-- Metade paga e metade em aberto do mesmo título não são duplicata uma da outra.
CREATE OR REPLACE FUNCTION public.rpc_buscar_duplicatas(p_tipo text, p_valor numeric, p_data date, p_descricao text, p_contraparte_id uuid DEFAULT NULL::uuid, p_nota_fiscal text DEFAULT NULL::text, p_excluir_id uuid DEFAULT NULL::uuid, p_grupo_parcela uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, descricao text, valor numeric, data_vencimento date, status text, contraparte_nome text, nota_fiscal text, confianca text, motivo text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_desc text := lower(regexp_replace(COALESCE(p_descricao, ''), '\s*\(\d+/\d+\)\s*$', ''));
  -- O campo já foi um Sim/Não: esses valores antigos não identificam nota nenhuma.
  v_nf text := NULLIF(lower(btrim(COALESCE(p_nota_fiscal, ''))), '');
BEGIN
  IF p_tipo NOT IN ('receita', 'despesa') THEN
    RAISE EXCEPTION 'tipo inválido: %', p_tipo;
  END IF;
  IF v_nf IN ('sim', 'não', 'nao', 's', 'n', '-') THEN
    v_nf := NULL;
  END IF;
  IF p_valor IS NULL OR p_data IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH cand AS (
    SELECT
      l.id, l.descricao, l.valor, l.data_vencimento, l.status, l.contraparte_nome, l.nota_fiscal,
      CASE
        WHEN v_nf IS NOT NULL
             AND lower(btrim(COALESCE(l.nota_fiscal, ''))) = v_nf
             AND (p_contraparte_id IS NULL OR l.contraparte_id IS NULL OR l.contraparte_id = p_contraparte_id)
          THEN 3
        WHEN p_contraparte_id IS NOT NULL
             AND l.contraparte_id = p_contraparte_id
             AND abs(l.valor - p_valor) < 0.01
             AND abs(l.data_vencimento - p_data) <= 3
          THEN 2
        WHEN v_desc <> ''
             AND similarity(lower(regexp_replace(l.descricao, '\s*\(\d+/\d+\)\s*$', '')), v_desc) >= 0.6
             AND l.valor BETWEEN p_valor * 0.99 AND p_valor * 1.01
             AND abs(l.data_vencimento - p_data) <= 5
          THEN 1
        ELSE 0
      END AS nivel
    FROM public.lancamentos l
    WHERE l.deleted_at IS NULL
      AND l.tipo = p_tipo
      AND l.status <> 'Cancelado'
      AND l.baixa_de_id IS NULL
      AND (p_excluir_id IS NULL OR l.id <> p_excluir_id)
      AND (p_grupo_parcela IS NULL OR l.grupo_parcela IS DISTINCT FROM p_grupo_parcela)
      -- Pré-filtro barato: NF igual ou na janela de data (o resto é decidido no CASE).
      AND (
        (v_nf IS NOT NULL AND lower(btrim(COALESCE(l.nota_fiscal, ''))) = v_nf)
        OR l.data_vencimento BETWEEN p_data - 5 AND p_data + 5
      )
  )
  SELECT
    c.id, c.descricao::text, c.valor::numeric, c.data_vencimento::date, c.status::text,
    c.contraparte_nome::text, c.nota_fiscal::text,
    CASE c.nivel WHEN 3 THEN 'certeza' WHEN 2 THEN 'alta' ELSE 'media' END,
    CASE c.nivel
      WHEN 3 THEN 'Mesma nota fiscal'
      WHEN 2 THEN 'Mesmo ' || CASE WHEN p_tipo = 'receita' THEN 'cliente' ELSE 'fornecedor' END
                  || ', mesmo valor e vencimento próximo'
      ELSE 'Descrição parecida, mesmo valor e vencimento próximo'
    END
  FROM cand c
  WHERE c.nivel > 0
  ORDER BY c.nivel DESC, abs(c.data_vencimento - p_data), c.id
  LIMIT 5;
END;
$function$;

-- ---------------------------------------------------------------------------
-- Comprovante enviado pelo cliente no portal (SPEC 203)
-- ---------------------------------------------------------------------------
-- Receber só uma parte também encerra a conferência: sem isso o comprovante ficaria em análise para
-- sempre e o cliente não conseguiria mandar o do restante. Excluir o parcial devolve para conferir.
-- Sem chave estrangeira de propósito: um segundo caminho até receitas deixaria ambígua a consulta
-- `receitas!inner(...)` que lista os comprovantes a conferir.
ALTER TABLE public.pagamentos_informados ADD COLUMN baixa_id uuid;
CREATE INDEX idx_pagamentos_informados_baixa ON public.pagamentos_informados (baixa_id) WHERE baixa_id IS NOT NULL;
COMMENT ON COLUMN public.pagamentos_informados.baixa_id IS 'SPEC 204. Recebimento parcial que encerrou a conferência; vazio quando foi a quitação.';

CREATE FUNCTION public.tr_baixa_parcial_encerra_informe()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.deleted_at IS NULL THEN
    UPDATE public.pagamentos_informados
      SET status = 'confirmado', decidido_por = auth.uid(), decidido_em = now(), baixa_id = NEW.id
      WHERE receita_id = NEW.baixa_de_id AND status = 'em_analise';
  ELSE
    UPDATE public.pagamentos_informados
      SET status = 'em_analise', decidido_por = NULL, decidido_em = NULL, baixa_id = NULL
      WHERE baixa_id = NEW.id AND status = 'confirmado'
        AND id = (SELECT i.id FROM public.pagamentos_informados i
          WHERE i.receita_id = NEW.baixa_de_id ORDER BY i.created_at DESC LIMIT 1);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tr_baixa_parcial_encerra_informe() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tr_baixa_parcial_encerra_informe AFTER INSERT ON public.receitas FOR EACH ROW
  WHEN (NEW.baixa_de_id IS NOT NULL) EXECUTE FUNCTION public.tr_baixa_parcial_encerra_informe();
CREATE TRIGGER tr_baixa_parcial_reabre_informe AFTER UPDATE OF deleted_at ON public.receitas FOR EACH ROW
  WHEN (NEW.baixa_de_id IS NOT NULL AND (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL))
  EXECUTE FUNCTION public.tr_baixa_parcial_encerra_informe();

-- Igual à da SPEC 203, menos numa coisa: desfazer a quitação não reabre o comprovante de um parcial que continua valendo.
CREATE OR REPLACE FUNCTION public.tg_receita_recebida_encerra_informe()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('Recebido', 'Pago') THEN
    UPDATE public.pagamentos_informados
      SET status = 'confirmado', decidido_por = auth.uid(), decidido_em = now()
      WHERE receita_id = NEW.id AND status = 'em_analise';
  ELSIF OLD.status IN ('Recebido', 'Pago') AND NEW.status IN ('Pendente', 'Atrasado') THEN
    UPDATE public.pagamentos_informados
      SET status = 'em_analise', decidido_por = NULL, decidido_em = NULL
      WHERE status = 'confirmado' AND baixa_id IS NULL
        AND id = (SELECT i.id FROM public.pagamentos_informados i
          WHERE i.receita_id = NEW.id ORDER BY i.created_at DESC LIMIT 1);
  END IF;
  RETURN NULL;
END;
$$;
