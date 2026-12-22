-- SPEC 185: fechamento gerencial do mês. Só leitura e soma: nenhum lançamento é alterado.
-- Tudo SECURITY INVOKER: a RLS do financeiro decide o que entra na conta. Não é fechamento contábil.

-- Prévia do mês: extrato por conta, resultado por competência, caixa e o que está pendente.
CREATE FUNCTION public.fechamento_previa(p_mes date)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_ini date := date_trunc('month', p_mes)::date;
  v_fim_mes date := (date_trunc('month', p_mes) + interval '1 month - 1 day')::date;
  v_fim date;
  v_pagos constant text[] := ARRAY['Recebido', 'Pago'];
  v_out jsonb;
BEGIN
  IF NOT public.can_view_financeiro() THEN
    RAISE EXCEPTION 'sem acesso ao financeiro' USING ERRCODE = '42501';
  END IF;
  IF p_mes IS NULL OR v_ini > v_hoje THEN RAISE EXCEPTION 'Escolha um mês que já começou'; END IF;
  v_fim := LEAST(v_fim_mes, v_hoje);

  WITH contas_mes AS (
    SELECT c.id, c.nome FROM public.contas c
    WHERE c.deleted_at IS NULL AND (c.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= v_fim_mes
  ),
  -- Dias sem extrato, agrupados em trechos seguidos. O extrato diz a primeira e a última movimentação,
  -- então trecho de até 5 dias conta como conta parada, não como falta.
  sem_extrato AS (
    SELECT c.id, d.dia::date AS dia,
      d.dia::date - (row_number() OVER (PARTITION BY c.id ORDER BY d.dia))::int AS trecho
    FROM contas_mes c CROSS JOIN generate_series(v_ini, v_fim, interval '1 day') d(dia)
    WHERE NOT EXISTS (SELECT 1 FROM public.extrato_importacoes i
      WHERE i.conta_id = c.id AND d.dia::date BETWEEN i.de AND i.ate)
  ),
  falta AS (
    SELECT DISTINCT ON (id) id, min(dia) AS de, max(dia) AS ate
    FROM sem_extrato GROUP BY id, trecho HAVING count(*) > 5
    ORDER BY id, count(*) DESC, min(dia)
  ),
  contas_json AS (
    SELECT jsonb_agg(jsonb_build_object(
      'nome', c.nome,
      'situacao', CASE
        WHEN NOT EXISTS (SELECT 1 FROM public.extrato_importacoes i WHERE i.conta_id = c.id AND i.de <= v_fim AND i.ate >= v_ini)
          THEN 'ausente'
        WHEN f.id IS NOT NULL THEN 'parcial' ELSE 'completo' END,
      'falta_de', f.de, 'falta_ate', f.ate,
      'a_conferir', (SELECT count(*) FROM public.extrato_movimentos m
        WHERE m.conta_id = c.id AND m.situacao = 'aberta' AND m.data BETWEEN v_ini AND v_fim)
    ) ORDER BY c.nome) AS j
    FROM contas_mes c LEFT JOIN falta f ON f.id = c.id
  ),
  lanc AS (
    SELECT l.*, COALESCE(l.data_competencia, l.data_vencimento) AS competencia
    FROM public.lancamentos l
    WHERE l.deleted_at IS NULL AND l.tipo IN ('receita', 'despesa') AND l.status <> 'Cancelado'
  ),
  comp AS (
    SELECT
      COALESCE(sum(valor) FILTER (WHERE tipo = 'receita' AND competencia BETWEEN v_ini AND v_fim_mes), 0) AS receitas,
      COALESCE(sum(valor) FILTER (WHERE tipo = 'despesa' AND competencia BETWEEN v_ini AND v_fim_mes), 0) AS despesas,
      COALESCE(sum(valor) FILTER (WHERE tipo = 'receita' AND competencia < v_ini), 0) AS receitas_ant,
      COALESCE(sum(valor) FILTER (WHERE tipo = 'despesa' AND competencia < v_ini), 0) AS despesas_ant,
      count(*) FILTER (WHERE categoria_id IS NULL AND competencia BETWEEN v_ini AND v_fim_mes) AS sem_categoria
    FROM lanc
    WHERE NOT COALESCE(is_fatura_payment, false)
      AND competencia BETWEEN (v_ini - interval '1 month')::date AND v_fim_mes
  ),
  -- Caixa: compra no cartão sai quando a fatura é paga, não na compra.
  caixa AS (
    SELECT
      COALESCE(sum(valor) FILTER (WHERE tipo = 'receita'), 0) AS entrou,
      COALESCE(sum(valor) FILTER (WHERE tipo = 'despesa'), 0) AS saiu,
      count(*) FILTER (WHERE conta_id IS NULL) AS sem_conta
    FROM lanc
    WHERE status = ANY (v_pagos) AND data_efetivacao BETWEEN v_ini AND v_fim
      AND (fatura_id IS NULL OR COALESCE(is_fatura_payment, false)) AND (cartao_id IS NULL OR COALESCE(is_fatura_payment, false))
  ),
  vencidos AS (
    SELECT tipo, count(*) AS qtd, sum(valor) AS valor FROM lanc
    WHERE NOT (status = ANY (v_pagos)) AND data_vencimento BETWEEN v_ini AND v_fim AND data_vencimento < v_hoje
      AND fatura_id IS NULL AND NOT COALESCE(is_fatura_payment, false)
    GROUP BY tipo
  )
  SELECT jsonb_build_object(
    'mes', v_ini, 'ate', v_fim, 'em_andamento', v_fim < v_fim_mes,
    'contas', COALESCE((SELECT j FROM contas_json), '[]'::jsonb),
    'receitas', comp.receitas, 'despesas', comp.despesas,
    'receitas_anterior', comp.receitas_ant, 'despesas_anterior', comp.despesas_ant,
    'entrou', caixa.entrou, 'saiu', caixa.saiu,
    'sem_categoria', comp.sem_categoria, 'sem_conta', caixa.sem_conta,
    'receber_vencido', (SELECT jsonb_build_object('qtd', COALESCE(sum(qtd), 0), 'valor', COALESCE(sum(valor), 0)) FROM vencidos WHERE tipo = 'receita'),
    'pagar_vencido', (SELECT jsonb_build_object('qtd', COALESCE(sum(qtd), 0), 'valor', COALESCE(sum(valor), 0)) FROM vencidos WHERE tipo = 'despesa')
  ) INTO v_out FROM comp, caixa;
  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION public.fechamento_previa(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fechamento_previa(date) TO authenticated;

-- Cada geração é uma versão que não muda: o número de um mês já apresentado fica como foi apresentado.
CREATE TABLE public.fechamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  mes date NOT NULL CHECK (mes = date_trunc('month', mes)::date),
  versao integer NOT NULL,
  dados jsonb NOT NULL,
  comentario text CHECK (length(comentario) <= 1000),
  gerado_em timestamptz NOT NULL DEFAULT now(),
  gerado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  gerado_por_nome text,
  UNIQUE (empresa_id, mes, versao)
);
CREATE INDEX fechamentos_gerado_por ON public.fechamentos (gerado_por);

ALTER TABLE public.fechamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY fechamentos_select ON public.fechamentos FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro()));
CREATE POLICY fechamentos_insert ON public.fechamentos FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro())
    AND (SELECT public.user_has_feature('financeiro', 'editor')) AND NOT (SELECT seguranca.eh_app_externo()));
REVOKE ALL ON public.fechamentos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT (mes, comentario) ON public.fechamentos TO authenticated;
GRANT ALL ON public.fechamentos TO service_role;

-- Quem chama escolhe só o mês e o comentário. Números, versão e autoria saem daqui.
CREATE FUNCTION public.tg_fechamento_montar()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  NEW.empresa_id := public.get_user_empresa_id();
  NEW.mes := date_trunc('month', NEW.mes)::date;
  NEW.comentario := NULLIF(btrim(NEW.comentario), '');
  PERFORM pg_advisory_xact_lock(hashtextextended('fechamento:' || NEW.empresa_id || NEW.mes, 0));
  NEW.versao := COALESCE((SELECT max(f.versao) FROM public.fechamentos f
    WHERE f.empresa_id = NEW.empresa_id AND f.mes = NEW.mes), 0) + 1;
  NEW.dados := public.fechamento_previa(NEW.mes);
  NEW.gerado_em := now();
  NEW.gerado_por := auth.uid();
  NEW.gerado_por_nome := (SELECT NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), '')
    FROM public.profiles p WHERE p.id = auth.uid());
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_fechamento_montar() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER fechamento_montar BEFORE INSERT ON public.fechamentos
  FOR EACH ROW EXECUTE FUNCTION public.tg_fechamento_montar();
