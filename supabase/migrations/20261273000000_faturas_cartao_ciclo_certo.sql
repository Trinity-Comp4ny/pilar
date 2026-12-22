-- Cartão de crédito: cada compra na fatura certa (SPEC 199).
--
-- O que estava errado (reproduzido em supabase/tests/faturas_ciclo.sql):
--  1. Compra parcelada caía inteira numa fatura só: todas as parcelas têm a mesma competência (a data da
--     compra) e a alocação olhava a competência antes do vencimento.
--  2. Mudar data, cartão ou parcela de uma compra não mudava a fatura.
--  3. Pagar a fatura só baixava as compras "Pendente": a retroativa, gravada como "Atrasado", ficava em aberto.
--  4. Compra lançada numa fatura já paga deixava a fatura "Paga" com saldo em aberto.
--  5. O limite usado ignorava compra marcada como paga antes de a fatura ser paga.
--  6. Compra no cartão contava como vencida no dia seguinte: quem vence é a fatura.
--
-- Não corrige o que já está gravado: realocar parcelas antigas muda o valor de faturas que o escritório já
-- conferiu. Isso é decisão à parte.

-- Fatura da compra: antes do fechamento, a do mês; no dia do fechamento ou depois, a do mês seguinte.
-- p_meses desloca a partir daí (a parcela 3 é a fatura da compra + 2).
CREATE OR REPLACE FUNCTION public.fatura_da_compra(p_cartao_id uuid, p_data_compra date, p_meses integer DEFAULT 0)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cartao record;
  v_mes date := date_trunc('month', p_data_compra)::date;
  v_mes_venc date;
  v_fim date;
  v_id uuid;
BEGIN
  SELECT id, empresa_id, dia_fechamento, dia_vencimento INTO v_cartao
  FROM cartoes WHERE id = p_cartao_id AND deleted_at IS NULL;
  IF v_cartao.id IS NULL OR v_cartao.dia_fechamento IS NULL OR p_data_compra IS NULL THEN
    RETURN NULL;
  END IF;

  -- Mês curto fecha no último dia: cartão que fecha dia 31 fecha 30/04.
  IF p_data_compra >= public._dia_no_mes(v_mes, v_cartao.dia_fechamento) THEN
    v_mes := (v_mes + interval '1 month')::date;
  END IF;
  v_mes := (v_mes + make_interval(months => p_meses))::date;
  v_fim := public._dia_no_mes(v_mes, v_cartao.dia_fechamento);

  -- O vencimento vem sempre depois do fechamento.
  v_mes_venc := v_mes;
  IF COALESCE(v_cartao.dia_vencimento, v_cartao.dia_fechamento) <= v_cartao.dia_fechamento THEN
    v_mes_venc := (v_mes + interval '1 month')::date;
  END IF;

  INSERT INTO faturas (empresa_id, cartao_id, mes_referencia, ano_referencia, data_inicio, data_fim, data_vencimento, status)
  VALUES (
    v_cartao.empresa_id, p_cartao_id, extract(month FROM v_mes)::int, extract(year FROM v_mes)::int,
    public._dia_no_mes((v_mes - interval '1 month')::date, v_cartao.dia_fechamento), v_fim,
    public._dia_no_mes(v_mes_venc, COALESCE(v_cartao.dia_vencimento, v_cartao.dia_fechamento)), 'Aberta'
  )
  ON CONFLICT (cartao_id, mes_referencia, ano_referencia) DO UPDATE SET updated_at = now(), deleted_at = NULL
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public._dia_no_mes(p_mes date, p_dia integer)
RETURNS date
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT date_trunc('month', p_mes)::date
    + LEAST(p_dia, extract(day FROM date_trunc('month', p_mes) + interval '1 month - 1 day')::int) - 1;
$$;

REVOKE ALL ON FUNCTION public.fatura_da_compra(uuid, date, integer), public._dia_no_mes(date, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fatura_da_compra(uuid, date, integer), public._dia_no_mes(date, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.find_or_create_fatura(p_cartao_id uuid, p_data_compra date)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$ SELECT public.fatura_da_compra(p_cartao_id, p_data_compra, 0); $$;

CREATE OR REPLACE FUNCTION public.tr_alocar_despesa_fatura()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_meses integer := COALESCE(NEW.parcela_numero, 1) - 1;
  v_dist integer;
BEGIN
  IF COALESCE(NEW.is_fatura_payment, false) THEN
    RETURN NEW;
  END IF;

  -- Saiu do cartão: sai da fatura.
  IF NEW.cartao_id IS NULL THEN
    NEW.fatura_id := NULL;
    RETURN NEW;
  END IF;

  -- Compra no cartão não atrasa: quem vence é a fatura.
  IF NEW.status = 'Atrasado' THEN
    NEW.status := 'Pendente';
  END IF;

  -- Fatura informada por quem grava, ou edição que não mexe no que define a fatura: fica como está.
  IF TG_OP = 'INSERT' AND NEW.fatura_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.fatura_id IS NOT NULL
     AND NEW.cartao_id IS NOT DISTINCT FROM OLD.cartao_id
     AND NEW.data_competencia IS NOT DISTINCT FROM OLD.data_competencia
     AND NEW.data_vencimento IS NOT DISTINCT FROM OLD.data_vencimento THEN
    RETURN NEW;
  END IF;

  -- Todas as parcelas de uma compra guardam a data da compra na competência: a parcela n cai n - 1 faturas
  -- depois da fatura da compra. Somar meses na data erraria em mês curto (30/01 + 1 mês = 28/02, mesma fatura).
  -- Competência que já anda com a parcela (importação, parcela remarcada) vale como está.
  v_dist := (extract(year FROM NEW.data_vencimento) - extract(year FROM NEW.data_competencia)) * 12
          + extract(month FROM NEW.data_vencimento) - extract(month FROM NEW.data_competencia);
  IF v_dist IS NULL OR v_dist < v_meses THEN
    v_meses := 0;
  END IF;
  NEW.fatura_id := public.fatura_da_compra(
    NEW.cartao_id, COALESCE(NEW.data_competencia, NEW.data_vencimento, CURRENT_DATE), v_meses);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_alocar_despesa_fatura ON public.despesas;
CREATE TRIGGER tr_alocar_despesa_fatura
  BEFORE INSERT OR UPDATE OF cartao_id, data_competencia, data_vencimento, status ON public.despesas
  FOR EACH ROW EXECUTE FUNCTION public.tr_alocar_despesa_fatura();

-- Total da fatura e, quando ela já foi paga, o status: compra que entra depois reabre o saldo.
CREATE OR REPLACE FUNCTION public._fatura_recalcular(p_fatura uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE faturas f SET
    valor_total = t.total,
    status = CASE
      WHEN f.status = 'Paga' AND t.total > f.valor_pago THEN 'Parcial'
      WHEN f.status = 'Parcial' AND t.total <= f.valor_pago THEN 'Paga'
      ELSE f.status
    END
  FROM (
    SELECT COALESCE(sum(valor), 0) AS total FROM despesas
    WHERE fatura_id = p_fatura AND cartao_id IS NOT NULL
      AND NOT COALESCE(is_fatura_payment, false) AND deleted_at IS NULL
  ) t
  WHERE f.id = p_fatura;
$$;
REVOKE ALL ON FUNCTION public._fatura_recalcular(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._fatura_recalcular(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.tr_recalc_fatura_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.fatura_id IS NOT NULL THEN
    PERFORM public._fatura_recalcular(OLD.fatura_id);
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.fatura_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.fatura_id IS DISTINCT FROM OLD.fatura_id) THEN
    PERFORM public._fatura_recalcular(NEW.fatura_id);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Sem lista de colunas: UPDATE OF não vê a fatura que o trigger de alocação acabou de trocar.
DROP TRIGGER IF EXISTS tr_recalc_fatura_total ON public.despesas;
DROP TRIGGER IF EXISTS tr_recalc_fatura_total_upd ON public.despesas;
CREATE TRIGGER tr_recalc_fatura_total
  AFTER INSERT OR DELETE ON public.despesas
  FOR EACH ROW EXECUTE FUNCTION public.tr_recalc_fatura_total();
CREATE TRIGGER tr_recalc_fatura_total_upd
  AFTER UPDATE ON public.despesas
  FOR EACH ROW
  WHEN (OLD.valor IS DISTINCT FROM NEW.valor OR OLD.fatura_id IS DISTINCT FROM NEW.fatura_id
    OR OLD.cartao_id IS DISTINCT FROM NEW.cartao_id OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at)
  EXECUTE FUNCTION public.tr_recalc_fatura_total();

-- Pagar a fatura baixa todas as compras em aberto dela, inclusive as gravadas como atrasadas.
CREATE OR REPLACE FUNCTION public.pagar_fatura(p_fatura_id uuid, p_conta_id uuid, p_valor_pago numeric DEFAULT NULL::numeric, p_data_pagamento date DEFAULT CURRENT_DATE, p_idempotency_key text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_fatura RECORD;
  v_valor_a_pagar numeric(12,2);
  v_empresa_id uuid;
  v_existing_fatura_id uuid;
BEGIN
  IF NOT public.can_view_financeiro() THEN
    RAISE EXCEPTION 'Sem permissão para pagar fatura';
  END IF;

  v_empresa_id := public.get_user_empresa_id();

  -- 0. Idempotency check
  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing_fatura_id
    FROM public.faturas
    WHERE empresa_id = v_empresa_id
      AND idempotency_key = p_idempotency_key
    LIMIT 1;

    IF v_existing_fatura_id IS NOT NULL THEN
      IF v_existing_fatura_id <> p_fatura_id THEN
        RAISE EXCEPTION 'Idempotency key reutilizada para outra fatura';
      END IF;
      RETURN;
    END IF;
  END IF;

  -- 1. Lock e buscar fatura
  SELECT f.*, cc.nome as cartao_nome
  INTO v_fatura
  FROM public.faturas f
  JOIN public.cartoes cc ON f.cartao_id = cc.id
  WHERE f.id = p_fatura_id
    AND f.deleted_at IS NULL
  FOR UPDATE;

  IF v_fatura IS NULL THEN
    RAISE EXCEPTION 'Fatura não encontrada';
  END IF;

  IF v_fatura.empresa_id <> v_empresa_id THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  IF v_fatura.status = 'Paga' THEN
    RAISE EXCEPTION 'Fatura já está paga';
  END IF;

  v_valor_a_pagar := COALESCE(p_valor_pago, v_fatura.valor_total - v_fatura.valor_pago);

  IF v_valor_a_pagar <= 0 THEN
    RAISE EXCEPTION 'Valor de pagamento inválido';
  END IF;

  IF v_valor_a_pagar > (v_fatura.valor_total - v_fatura.valor_pago) THEN
    RAISE EXCEPTION 'Valor excede o saldo devedor da fatura (restante: %)',
      (v_fatura.valor_total - v_fatura.valor_pago);
  END IF;

  -- 2. Atualizar fatura
  UPDATE public.faturas SET
    valor_pago = valor_pago + v_valor_a_pagar,
    conta_pagamento_id = p_conta_id,
    data_pagamento = p_data_pagamento,
    status = CASE
      WHEN (valor_pago + v_valor_a_pagar) >= valor_total THEN 'Paga'
      ELSE 'Parcial'
    END,
    idempotency_key = COALESCE(idempotency_key, p_idempotency_key)
  WHERE id = p_fatura_id;

  -- 3. Se totalmente paga, marcar despesas do cartão como Pago
  IF (v_fatura.valor_pago + v_valor_a_pagar) >= v_fatura.valor_total THEN
    UPDATE public.despesas SET
      status = 'Pago',
      data_pagamento = p_data_pagamento
    WHERE fatura_id = p_fatura_id
      AND cartao_id IS NOT NULL
      AND deleted_at IS NULL
      AND status IN ('Pendente', 'Atrasado');
  END IF;

  -- 4. Criar débito na conta bancária (marcado como pagamento de fatura)
  INSERT INTO public.despesas (
    empresa_id, descricao, valor, data_vencimento, data_pagamento,
    status, conta_id, cartao_id, fatura_id, observacao, is_fatura_payment
  ) VALUES (
    v_fatura.empresa_id,
    'Pgto Fatura ' || v_fatura.cartao_nome || ' ' ||
      LPAD(v_fatura.mes_referencia::TEXT, 2, '0') || '/' || v_fatura.ano_referencia,
    v_valor_a_pagar,
    v_fatura.data_vencimento,
    p_data_pagamento,
    'Pago',
    p_conta_id,
    NULL,
    p_fatura_id,
    'Pagamento de fatura de cartão de crédito',
    true
  );
END;
$function$;

-- Abrir a Carteira garante as faturas do período; a regra de datas é a mesma da compra.
CREATE OR REPLACE FUNCTION public.gerar_fatura(p_cartao_id uuid, p_mes integer, p_ano integer)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa uuid;
  v_id uuid;
BEGIN
  IF NOT public.can_view_financeiro() THEN
    RAISE EXCEPTION 'Sem permissão para gerar fatura';
  END IF;
  SELECT empresa_id INTO v_empresa FROM cartoes WHERE id = p_cartao_id AND deleted_at IS NULL;
  IF v_empresa IS NULL THEN
    RAISE EXCEPTION 'Cartão não encontrado';
  END IF;
  IF v_empresa <> public.get_user_empresa_id() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  -- O mês de referência é o do fechamento: a véspera dele está sempre dentro do ciclo.
  SELECT public.fatura_da_compra(p_cartao_id, public._dia_no_mes(make_date(p_ano, p_mes, 1), c.dia_fechamento) - 1, 0)
  INTO v_id FROM cartoes c WHERE c.id = p_cartao_id;

  UPDATE despesas d SET fatura_id = v_id
  FROM faturas f
  WHERE f.id = v_id AND d.cartao_id = p_cartao_id AND d.deleted_at IS NULL AND d.fatura_id IS NULL
    AND d.data_vencimento >= f.data_inicio AND d.data_vencimento < f.data_fim;
  PERFORM public._fatura_recalcular(v_id);
  RETURN v_id;
END;
$$;

-- Limite usado = o que falta pagar das faturas do cartão.
CREATE OR REPLACE VIEW public.view_cartao_resumo WITH (security_invoker = true) AS
SELECT c.id, c.nome, c.empresa_id, c.dia_fechamento, c.dia_vencimento, c.cor, c.limite, c.conta_pagamento_id, c.tipo,
  u.usado, c.limite - u.usado AS disponivel
FROM public.cartoes c
CROSS JOIN LATERAL (
  SELECT COALESCE(sum(GREATEST(f.valor_total - f.valor_pago, 0)), 0)::numeric AS usado
  FROM public.faturas f WHERE f.cartao_id = c.id AND f.deleted_at IS NULL
) u
WHERE c.deleted_at IS NULL;

-- Vencidos sem as compras do cartão (item 6).
CREATE OR REPLACE FUNCTION public.get_titulos_posicao(p_tipo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_ini_mes date := date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo'))::date;
  v_fim_mes date := (date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo')) + interval '1 month - 1 day')::date;
  v_pagos constant text[] := ARRAY['Recebido','Recebida','Pago','Concluída'];
  v_out jsonb;
BEGIN
  IF p_tipo NOT IN ('receita', 'despesa') THEN
    RAISE EXCEPTION 'tipo inválido: %', p_tipo;
  END IF;

  SELECT jsonb_build_object(
    'vencidos', jsonb_build_object(
      'qtd',   count(*) FILTER (WHERE NOT b.pago AND NOT b.no_cartao AND b.data_vencimento < v_hoje),
      'valor', COALESCE(sum(b.valor) FILTER (WHERE NOT b.pago AND NOT b.no_cartao AND b.data_vencimento < v_hoje), 0)),
    'hoje', jsonb_build_object(
      'qtd',   count(*) FILTER (WHERE NOT b.pago AND b.data_vencimento = v_hoje),
      'valor', COALESCE(sum(b.valor) FILTER (WHERE NOT b.pago AND b.data_vencimento = v_hoje), 0)),
    'semana', jsonb_build_object(
      'qtd',   count(*) FILTER (WHERE NOT b.pago AND b.data_vencimento BETWEEN v_hoje + 1 AND v_hoje + 7),
      'valor', COALESCE(sum(b.valor) FILTER (WHERE NOT b.pago AND b.data_vencimento BETWEEN v_hoje + 1 AND v_hoje + 7), 0)),
    'futuro', jsonb_build_object(
      'qtd',   count(*) FILTER (WHERE NOT b.pago AND b.data_vencimento > v_hoje + 7),
      'valor', COALESCE(sum(b.valor) FILTER (WHERE NOT b.pago AND b.data_vencimento > v_hoje + 7), 0)),
    'pagos_mes', jsonb_build_object(
      'qtd',   count(*) FILTER (WHERE b.pago AND b.data_vencimento BETWEEN v_ini_mes AND v_fim_mes),
      'valor', COALESCE(sum(b.valor) FILTER (WHERE b.pago AND b.data_vencimento BETWEEN v_ini_mes AND v_fim_mes), 0)),
    'hoje_data', v_hoje
  )
  INTO v_out
  FROM (
    SELECT l.valor, l.data_vencimento, (l.status = ANY(v_pagos)) AS pago, l.fatura_id IS NOT NULL AS no_cartao
    FROM public.lancamentos l
    WHERE l.deleted_at IS NULL
      AND l.status <> 'Cancelado'
      AND l.is_fatura_payment = false
      AND l.tipo = p_tipo
  ) b;

  RETURN v_out;
END;
$function$;

-- A rotina diária não marca compra no cartão como atrasada.
CREATE OR REPLACE FUNCTION public.rpc_atualizar_status_atrasados()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  receitas_atualizadas INTEGER := 0;
  despesas_atualizadas INTEGER := 0;
BEGIN
  -- Marcar receitas pendentes vencidas como Atrasado
  UPDATE receitas
  SET status = 'Atrasado'
  WHERE status = 'Pendente'
    AND data_vencimento < CURRENT_DATE
    AND deleted_at IS NULL;
  GET DIAGNOSTICS receitas_atualizadas = ROW_COUNT;

  -- Marcar despesas pendentes vencidas como Atrasado
  UPDATE despesas
  SET status = 'Atrasado'
  WHERE status = 'Pendente'
    AND data_vencimento < CURRENT_DATE
    AND cartao_id IS NULL
    AND deleted_at IS NULL;
  GET DIAGNOSTICS despesas_atualizadas = ROW_COUNT;

  RETURN json_build_object(
    'receitas_atualizadas', receitas_atualizadas,
    'despesas_atualizadas', despesas_atualizadas
  );
END;
$function$;
