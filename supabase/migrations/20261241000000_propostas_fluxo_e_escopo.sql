-- A proposta passa a nascer de um fluxo (fluxos_disciplinas) e a carregar o escopo que será cobrado depois:
-- entregáveis, prazo, revisões incluídas e parcela por disciplina, além do preço da revisão fora do escopo.
-- No aceite, o projeto criado herda o fluxo e as datas saem dos prazos. Tudo é aditivo e opcional.

ALTER TABLE public.propostas
  ADD COLUMN IF NOT EXISTS fluxo_id uuid REFERENCES public.fluxos_disciplinas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revisao_extra_hora numeric CHECK (revisao_extra_hora >= 0),
  ADD COLUMN IF NOT EXISTS revisao_extra_prancha numeric CHECK (revisao_extra_prancha >= 0);

CREATE INDEX IF NOT EXISTS idx_propostas_fluxo ON public.propostas (fluxo_id) WHERE fluxo_id IS NOT NULL;

ALTER TABLE public.proposta_disciplinas
  ADD COLUMN IF NOT EXISTS entregaveis text,
  ADD COLUMN IF NOT EXISTS prazo_dias integer CHECK (prazo_dias BETWEEN 0 AND 3650),
  ADD COLUMN IF NOT EXISTS revisoes_incluidas integer CHECK (revisoes_incluidas BETWEEN 0 AND 999),
  ADD COLUMN IF NOT EXISTS parcela_pct numeric CHECK (parcela_pct BETWEEN 0 AND 100),
  -- posicao: ordem de exibição; etapa: disciplinas com a mesma etapa correm em paralelo.
  ADD COLUMN IF NOT EXISTS posicao integer,
  ADD COLUMN IF NOT EXISTS etapa integer;

CREATE OR REPLACE FUNCTION public.rpc_salvar_proposta_disciplinas(p_proposta_id uuid, p_disciplinas jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_empresa_id uuid;
  v_valor_proposto numeric;
  v_custo numeric;
BEGIN
  SELECT empresa_id, valor_proposto
    INTO v_empresa_id, v_valor_proposto
    FROM propostas
   WHERE id = p_proposta_id
     AND deleted_at IS NULL;

  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Proposta nao encontrada ou sem acesso';
  END IF;

  IF NOT public.user_has_feature('propostas', 'editor') THEN
    RAISE EXCEPTION 'Sem permissao para editar a proposta';
  END IF;
  IF NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'Sem permissao para editar as disciplinas da proposta';
  END IF;

  DELETE FROM proposta_disciplinas WHERE proposta_id = p_proposta_id;

  INSERT INTO proposta_disciplinas (
    empresa_id, proposta_id, disciplina, horas_estimadas, custo_hora, valor_venda,
    entregaveis, prazo_dias, revisoes_incluidas, parcela_pct, posicao, etapa
  )
  SELECT v_empresa_id,
         p_proposta_id,
         btrim(d->>'disciplina'),
         COALESCE((d->>'horas_estimadas')::numeric, 0),
         COALESCE((d->>'custo_hora')::numeric, 0),
         COALESCE((d->>'valor_venda')::numeric, 0),
         NULLIF(btrim(d->>'entregaveis'), ''),
         (d->>'prazo_dias')::integer,
         (d->>'revisoes_incluidas')::integer,
         (d->>'parcela_pct')::numeric,
         n::integer,
         (d->>'etapa')::integer
    FROM jsonb_array_elements(COALESCE(p_disciplinas, '[]'::jsonb)) WITH ORDINALITY AS t(d, n)
   WHERE btrim(COALESCE(d->>'disciplina', '')) <> '';

  -- Recalcula custo estimado (soma horas x custo/hora) e margem sobre o valor
  -- proposto atual da proposta. Colunas que ate entao ficavam mortas.
  SELECT COALESCE(SUM(horas_estimadas * custo_hora), 0)
    INTO v_custo
    FROM proposta_disciplinas
   WHERE proposta_id = p_proposta_id;

  UPDATE propostas
     SET custo_estimado = v_custo,
         margem_estimada_pct = CASE
           WHEN COALESCE(v_valor_proposto, 0) > 0
             THEN ROUND(((v_valor_proposto - v_custo) / v_valor_proposto) * 100, 2)
           ELSE NULL
         END
   WHERE id = p_proposta_id;
END;
$$;

-- Parte da 20261234310000 (mesma assinatura, grants mantidos): acrescenta o fluxo, a descrição e as datas.
CREATE OR REPLACE FUNCTION public.rpc_converter_proposta_projeto(p_proposta_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_proposta RECORD;
  v_empresa_id UUID;
  v_projeto_id UUID;
  v_cliente_id UUID;
  v_lead_cliente_id UUID;
  v_disc RECORD;
  v_disciplinas_json JSONB := '[]'::JSONB;
  v_codigo TEXT;
  v_seq INT;
  v_ordem INT := 0;
  v_caller_empresa_id UUID;
  v_margem_alvo NUMERIC;
  v_etapa INT;
  v_etapa_atual INT;
  v_inicio_etapa DATE := CURRENT_DATE;
  v_fim_etapa DATE := CURRENT_DATE;
  v_fim DATE;
  v_fim_projeto DATE;
BEGIN
  v_caller_empresa_id := public.get_user_empresa_id();

  IF v_caller_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  SELECT * INTO v_proposta FROM propostas WHERE id = p_proposta_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proposta não encontrada';
  END IF;

  IF v_proposta.empresa_id != v_caller_empresa_id THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  IF v_proposta.projeto_id IS NOT NULL THEN
    RAISE EXCEPTION 'Proposta já foi convertida em projeto';
  END IF;

  v_empresa_id := v_proposta.empresa_id;

  -- Margem-alvo da simulação (SPEC 168). Valor inválido ou fora de 0..99 é ignorado.
  v_margem_alvo := NULL;
  IF jsonb_typeof(v_proposta.dados_simulacao) = 'object'
     AND jsonb_typeof(v_proposta.dados_simulacao -> 'margemAlvoPct') = 'number' THEN
    v_margem_alvo := (v_proposta.dados_simulacao ->> 'margemAlvoPct')::NUMERIC;
    IF v_margem_alvo < 0 OR v_margem_alvo >= 100 THEN
      v_margem_alvo := NULL;
    END IF;
  END IF;

  -- Fix B: resolver o cliente; proposta de lead sem cliente promove o lead.
  v_cliente_id := v_proposta.cliente_id;
  IF v_cliente_id IS NULL AND v_proposta.lead_id IS NOT NULL THEN
    SELECT cliente_id INTO v_lead_cliente_id
    FROM leads WHERE id = v_proposta.lead_id AND deleted_at IS NULL;

    IF v_lead_cliente_id IS NOT NULL THEN
      v_cliente_id := v_lead_cliente_id;
    ELSIF EXISTS (SELECT 1 FROM leads WHERE id = v_proposta.lead_id AND deleted_at IS NULL) THEN
      v_cliente_id := rpc_converter_lead_cliente(v_proposta.lead_id);
    END IF;
  END IF;

  SELECT COALESCE(MAX(
    CASE WHEN codigo_projeto ~ '^PRJ-\d+$'
      THEN CAST(SUBSTRING(codigo_projeto FROM 5) AS INT)
      ELSE 0
    END
  ), 0) + 1
  INTO v_seq
  FROM projetos
  WHERE empresa_id = v_empresa_id;

  v_codigo := 'PRJ-' || LPAD(v_seq::TEXT, 4, '0');

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'nome', pd.disciplina,
    'horas_estimadas', pd.horas_estimadas,
    'custo_hora', pd.custo_hora,
    'valor_venda', pd.valor_venda
  )), '[]'::JSONB)
  INTO v_disciplinas_json
  FROM proposta_disciplinas pd
  WHERE pd.proposta_id = p_proposta_id;

  INSERT INTO projetos (
    empresa_id, codigo_projeto, nome, cliente_id, valor_contrato,
    area_m2, localizacao, status, prioridade, disciplinas,
    data_inicio, data_previsao, observacao, fluxo_id, fluxo_visto_em
  ) VALUES (
    v_empresa_id,
    v_codigo,
    v_proposta.titulo,
    v_cliente_id,
    COALESCE(v_proposta.valor_proposto, 0),
    v_proposta.area_m2,
    v_proposta.localizacao,
    'Planejamento',
    'Media',
    v_disciplinas_json,
    CURRENT_DATE,
    CASE WHEN v_proposta.prazo_estimado_dias IS NOT NULL
      THEN CURRENT_DATE + (v_proposta.prazo_estimado_dias || ' days')::INTERVAL
      ELSE NULL
    END,
    v_proposta.observacao,
    v_proposta.fluxo_id,
    (SELECT updated_at FROM fluxos_disciplinas WHERE id = v_proposta.fluxo_id AND empresa_id = v_empresa_id)
  )
  RETURNING id INTO v_projeto_id;

  FOR v_disc IN
    SELECT disciplina, horas_estimadas, custo_hora, valor_venda, entregaveis, prazo_dias, etapa
    FROM proposta_disciplinas
    WHERE proposta_id = p_proposta_id
    ORDER BY posicao, created_at
  LOOP
    v_ordem := v_ordem + 1;

    -- Cada etapa começa quando a anterior termina; dentro da etapa as disciplinas correm juntas.
    v_etapa := COALESCE(v_disc.etapa, v_ordem);
    IF v_etapa IS DISTINCT FROM v_etapa_atual THEN
      v_inicio_etapa := v_fim_etapa;
      v_etapa_atual := v_etapa;
    END IF;
    v_fim := NULL;
    IF v_disc.prazo_dias > 0 THEN
      SELECT dia::date INTO v_fim
        FROM generate_series(v_inicio_etapa + 1, v_inicio_etapa + v_disc.prazo_dias * 2 + 7, interval '1 day') AS dia
       WHERE extract(isodow FROM dia) < 6
       ORDER BY dia
      OFFSET v_disc.prazo_dias - 1 LIMIT 1;
      v_fim_etapa := GREATEST(v_fim_etapa, v_fim);
      v_fim_projeto := GREATEST(v_fim_projeto, v_fim);
    END IF;

    INSERT INTO projeto_orcamento_fases (
      empresa_id, projeto_id, disciplina, horas_estimadas, custo_hora, valor_venda, margem_alvo_pct
    ) VALUES (
      v_empresa_id, v_projeto_id, v_disc.disciplina,
      v_disc.horas_estimadas, v_disc.custo_hora, v_disc.valor_venda,
      COALESCE(
        v_margem_alvo,
        CASE WHEN v_disc.custo_hora > 0 AND v_disc.horas_estimadas > 0 AND v_disc.valor_venda > 0
          THEN ROUND(((v_disc.valor_venda - (v_disc.horas_estimadas * v_disc.custo_hora)) / v_disc.valor_venda) * 100, 2)
          ELSE 20.0
        END
      )
    );

    -- Fix A
    INSERT INTO projeto_disciplinas (
      projeto_id, nome, horas_estimadas, custo_hora, ordem_etapa, status, descricao, data_inicio, data_fim
    ) VALUES (
      v_projeto_id, v_disc.disciplina,
      COALESCE(v_disc.horas_estimadas, 0), COALESCE(v_disc.custo_hora, 0),
      v_etapa, 'Não Iniciado', v_disc.entregaveis,
      CASE WHEN v_fim IS NOT NULL THEN v_inicio_etapa END, v_fim
    );
  END LOOP;

  IF v_fim_projeto IS NOT NULL THEN
    UPDATE projetos SET data_previsao = v_fim_projeto WHERE id = v_projeto_id;
  END IF;

  UPDATE propostas
  SET projeto_id = v_projeto_id,
      status = 'aceita',
      cliente_id = v_cliente_id
  WHERE id = p_proposta_id;

  RETURN v_projeto_id;
END;
$function$;

NOTIFY pgrst, 'reload schema';
