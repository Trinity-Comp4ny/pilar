-- Cadastros do financeiro num lugar só (SPEC 197): quantos lançamentos usam cada categoria e
-- centro de custo, e juntar um no outro sem deixar lançamento sem classificação.
-- SECURITY INVOKER nas duas: quem decide o que a pessoa vê e muda é a RLS de cada tabela
-- (empresa + can_view_financeiro).

CREATE OR REPLACE FUNCTION public.cadastros_financeiros_uso()
RETURNS TABLE (cadastro_id uuid, usos integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT u.cadastro_id, count(DISTINCT u.lancamento_id)::integer
  FROM (
    SELECT r.categoria_id AS cadastro_id, r.id AS lancamento_id FROM public.receitas r WHERE r.deleted_at IS NULL
    UNION ALL
    SELECT d.categoria_id, d.id FROM public.despesas d WHERE d.deleted_at IS NULL
    UNION ALL
    SELECT r.centro_custo_id, r.id FROM public.receitas r WHERE r.deleted_at IS NULL
    UNION ALL
    SELECT d.centro_custo_id, d.id FROM public.despesas d WHERE d.deleted_at IS NULL
    UNION ALL
    SELECT t.centro_custo_id, t.lancamento_id
    FROM public.lancamento_rateios t
    WHERE EXISTS (SELECT 1 FROM public.receitas r WHERE r.id = t.lancamento_id AND r.deleted_at IS NULL)
       OR EXISTS (SELECT 1 FROM public.despesas d WHERE d.id = t.lancamento_id AND d.deleted_at IS NULL)
  ) u
  WHERE u.cadastro_id IS NOT NULL
  GROUP BY u.cadastro_id;
$$;

COMMENT ON FUNCTION public.cadastros_financeiros_uso() IS
  'Lançamentos não excluídos que usam cada categoria ou centro de custo (SPEC 197).';

-- Passa tudo que usa p_de para p_para e exclui p_de, numa transação só.
CREATE OR REPLACE FUNCTION public.juntar_cadastro_financeiro(p_tabela text, p_de uuid, p_para uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_total integer := 0;
  v_linhas integer;
BEGIN
  IF p_de IS NULL OR p_para IS NULL OR p_de = p_para THEN
    RAISE EXCEPTION 'Escolha outro cadastro para receber os lançamentos';
  END IF;

  IF p_tabela = 'categorias_financeiras' THEN
    PERFORM 1 FROM public.categorias_financeiras de
      JOIN public.categorias_financeiras para ON para.id = p_para AND para.tipo = de.tipo AND para.empresa_id = de.empresa_id
      WHERE de.id = p_de AND de.deleted_at IS NULL AND para.deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'As duas categorias precisam existir e ser do mesmo tipo';
    END IF;

    UPDATE public.receitas SET categoria_id = p_para WHERE categoria_id = p_de AND deleted_at IS NULL;
    GET DIAGNOSTICS v_total = ROW_COUNT;
    UPDATE public.despesas SET categoria_id = p_para WHERE categoria_id = p_de AND deleted_at IS NULL;
    GET DIAGNOSTICS v_linhas = ROW_COUNT;
    v_total := v_total + v_linhas;
    UPDATE public.grupos_parcela SET categoria_id = p_para WHERE categoria_id = p_de;
    PERFORM public.rpc_soft_delete('categorias_financeiras', p_de);

  ELSIF p_tabela = 'centros_custo' THEN
    PERFORM 1 FROM public.centros_custo de
      JOIN public.centros_custo para ON para.id = p_para AND para.empresa_id = de.empresa_id
      WHERE de.id = p_de AND de.deleted_at IS NULL AND para.deleted_at IS NULL AND para.ativo;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Os dois centros de custo precisam existir, e o que recebe precisa estar ativo';
    END IF;

    SELECT COALESCE(max(u.usos), 0) INTO v_total
      FROM public.cadastros_financeiros_uso() u WHERE u.cadastro_id = p_de;
    UPDATE public.receitas SET centro_custo_id = p_para WHERE centro_custo_id = p_de AND deleted_at IS NULL;
    UPDATE public.despesas SET centro_custo_id = p_para WHERE centro_custo_id = p_de AND deleted_at IS NULL;
    UPDATE public.grupos_parcela SET centro_custo_id = p_para WHERE centro_custo_id = p_de;

    -- Lançamento já rateado entre os dois: soma as partes numa linha só.
    WITH saem AS (
      DELETE FROM public.lancamento_rateios de
      USING public.lancamento_rateios para
      WHERE de.centro_custo_id = p_de AND para.centro_custo_id = p_para
        AND para.lancamento_id = de.lancamento_id AND para.tipo_lancamento = de.tipo_lancamento
      RETURNING para.id AS para_id, de.percentual, de.valor
    )
    UPDATE public.lancamento_rateios t
      SET percentual = t.percentual + s.percentual,
          valor = CASE WHEN t.valor IS NULL AND s.valor IS NULL THEN NULL ELSE COALESCE(t.valor, 0) + COALESCE(s.valor, 0) END
      FROM saem s WHERE t.id = s.para_id;
    UPDATE public.lancamento_rateios SET centro_custo_id = p_para WHERE centro_custo_id = p_de;
    UPDATE public.centros_custo SET deleted_at = now() WHERE id = p_de;

  ELSE
    RAISE EXCEPTION 'Cadastro desconhecido';
  END IF;

  RETURN v_total;
END;
$$;

COMMENT ON FUNCTION public.juntar_cadastro_financeiro(text, uuid, uuid) IS
  'Passa os lançamentos de uma categoria ou centro de custo para outro e exclui o de origem (SPEC 197).';

REVOKE ALL ON FUNCTION public.cadastros_financeiros_uso() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.juntar_cadastro_financeiro(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cadastros_financeiros_uso() TO authenticated;
GRANT EXECUTE ON FUNCTION public.juntar_cadastro_financeiro(text, uuid, uuid) TO authenticated;
