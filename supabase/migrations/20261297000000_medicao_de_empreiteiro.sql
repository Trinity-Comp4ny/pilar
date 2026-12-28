-- SPEC 218: medição de empreiteiro.
--
-- O escritório registra o que o empreiteiro cobrou, confere com o que o diário mediu e aprova a
-- quantidade certa. Só a aprovação cria a despesa na conta da obra, pela mesma função da despesa
-- digitada à mão: a taxa de administração sai igual.
--
-- Aprovada = tem despesa (lancamento_id). Não há coluna de status para as duas nunca divergirem.

CREATE TABLE public.obra_medicao_empreiteiro (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id             uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  fornecedor_id       uuid NOT NULL REFERENCES public.fornecedores(id),
  obra_frente_id      uuid REFERENCES public.obra_frente(id) ON DELETE SET NULL,
  servico             text NOT NULL CHECK (length(btrim(servico)) BETWEEN 1 AND 160),
  unidade             text NOT NULL CHECK (length(btrim(unidade)) BETWEEN 1 AND 20),
  medido_ate          date NOT NULL,
  quantidade_cobrada  numeric(14,3) NOT NULL CHECK (quantidade_cobrada > 0),
  valor_unitario      numeric(14,2) NOT NULL CHECK (valor_unitario > 0),
  -- Preenchidas só pela aprovação.
  quantidade_aprovada numeric(14,3) CHECK (quantidade_aprovada > 0),
  quantidade_diario   numeric(14,3),
  lancamento_id       uuid UNIQUE REFERENCES public.obra_conta_lancamento(id) ON DELETE SET NULL,
  aprovado_por        uuid,
  aprovado_em         timestamptz,
  created_by          uuid DEFAULT auth.uid(),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_obra_medicao_empreiteiro_empresa ON public.obra_medicao_empreiteiro (empresa_id);
CREATE INDEX idx_obra_medicao_empreiteiro_obra ON public.obra_medicao_empreiteiro (obra_id, medido_ate DESC);
CREATE INDEX idx_obra_medicao_empreiteiro_fornecedor ON public.obra_medicao_empreiteiro (fornecedor_id);
CREATE INDEX idx_obra_medicao_empreiteiro_frente ON public.obra_medicao_empreiteiro (obra_frente_id);
COMMENT ON TABLE public.obra_medicao_empreiteiro IS
  'SPEC 218. O que o empreiteiro cobrou por serviço executado. Com lancamento_id está aprovada e virou despesa da obra.';
COMMENT ON COLUMN public.obra_medicao_empreiteiro.quantidade_diario IS
  'Saldo do diário no momento da aprovação: medido até a data menos o já aprovado. Nulo quando o diário não mediu o serviço.';

ALTER TABLE public.obra_medicao_empreiteiro ENABLE ROW LEVEL SECURITY;
-- Mesma porta da conta da obra (ADR 0046), mais o módulo Obras.
CREATE POLICY obra_medicao_empreiteiro_select ON public.obra_medicao_empreiteiro FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id())
    AND (SELECT public.can_view_financeiro()) AND (SELECT public.user_has_feature('obras')));
CREATE POLICY obra_medicao_empreiteiro_insert ON public.obra_medicao_empreiteiro FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id())
    AND (SELECT public.can_view_financeiro()) AND (SELECT public.user_has_feature('obras', 'editor')));
-- Aprovada não muda nem sai: primeiro desfaz a despesa.
CREATE POLICY obra_medicao_empreiteiro_update ON public.obra_medicao_empreiteiro FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND lancamento_id IS NULL
    AND (SELECT public.can_view_financeiro()) AND (SELECT public.user_has_feature('obras', 'editor')))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND lancamento_id IS NULL);
CREATE POLICY obra_medicao_empreiteiro_delete ON public.obra_medicao_empreiteiro FOR DELETE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND lancamento_id IS NULL
    AND (SELECT public.can_view_financeiro()) AND (SELECT public.user_has_feature('obras', 'editor')));

REVOKE ALL ON public.obra_medicao_empreiteiro FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.obra_medicao_empreiteiro TO authenticated;
-- As colunas da aprovação ficam de fora: só a função escreve nelas.
GRANT INSERT (obra_id, fornecedor_id, obra_frente_id, servico, unidade, medido_ate, quantidade_cobrada, valor_unitario),
      UPDATE (fornecedor_id, obra_frente_id, servico, unidade, medido_ate, quantidade_cobrada, valor_unitario)
  ON public.obra_medicao_empreiteiro TO authenticated;
GRANT ALL ON public.obra_medicao_empreiteiro TO service_role;

CREATE TRIGGER trg_obra_medicao_empreiteiro_updated_at BEFORE UPDATE ON public.obra_medicao_empreiteiro
  FOR EACH ROW EXECUTE FUNCTION public.tg_pilar_touch_updated_at();
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.obra_medicao_empreiteiro
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();
CREATE TRIGGER zz_mesma_empresa_obra_id BEFORE INSERT OR UPDATE ON public.obra_medicao_empreiteiro
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('obra_id', 'obras', 'id');
CREATE TRIGGER zz_mesma_empresa_fornecedor_id BEFORE INSERT OR UPDATE ON public.obra_medicao_empreiteiro
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('fornecedor_id', 'fornecedores', 'id');
CREATE TRIGGER zz_mesma_empresa_obra_frente_id BEFORE INSERT OR UPDATE ON public.obra_medicao_empreiteiro
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('obra_frente_id', 'obra_frente', 'id');
CREATE TRIGGER zz_mesma_empresa_lancamento_id BEFORE INSERT OR UPDATE ON public.obra_medicao_empreiteiro
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('lancamento_id', 'obra_conta_lancamento', 'id');

-- "Reboco  Interno" e "reboco interno", "m²" e "m2" são a mesma coisa. Espelhada em medicaoEmpreiteiro.ts.
CREATE FUNCTION public._medicao_chave(p_servico text, p_unidade text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT lower(btrim(regexp_replace(p_servico, '\s+', ' ', 'g'))) || '|'
      || translate(lower(btrim(p_unidade)), '²³', '23')
$$;
REVOKE ALL ON FUNCTION public._medicao_chave(text, text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.rpc_obra_medicao_aprovar(
  p_id uuid, p_quantidade numeric, p_data date,
  p_pago_por text DEFAULT 'cliente', p_confirmada_portal boolean DEFAULT true
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_med     public.obra_medicao_empreiteiro;
  v_chave   text;
  v_diario  numeric;
  v_valor   numeric(14,2);
  v_lanc    public.obra_conta_lancamento;
BEGIN
  IF auth.uid() IS NULL OR v_empresa IS NULL
    OR NOT COALESCE(public.can_view_financeiro(), false)
    OR NOT COALESCE(public.user_has_feature('obras', 'editor'), false)
  THEN
    RAISE EXCEPTION 'Sem permissão para aprovar a medição' USING ERRCODE = '42501';
  END IF;
  IF p_quantidade IS NULL OR p_quantidade <= 0 THEN
    RAISE EXCEPTION 'Informe uma quantidade maior que zero' USING ERRCODE = '22023';
  END IF;
  IF p_data IS NULL THEN
    RAISE EXCEPTION 'Informe a data da despesa' USING ERRCODE = '22023';
  END IF;

  -- A trava impede dois cliques (ou duas pessoas) de lançarem a mesma despesa.
  SELECT * INTO v_med FROM public.obra_medicao_empreiteiro
  WHERE id = p_id AND empresa_id = v_empresa FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Medição não encontrada' USING ERRCODE = 'P0002';
  END IF;
  IF v_med.lancamento_id IS NOT NULL THEN
    RAISE EXCEPTION 'Esta medição já foi aprovada' USING ERRCODE = '22023';
  END IF;

  v_valor := round(p_quantidade * v_med.valor_unitario, 2);
  IF v_valor <= 0 THEN
    RAISE EXCEPTION 'O valor da medição ficou zerado' USING ERRCODE = '22023';
  END IF;

  -- Foto do que o diário dizia: explica depois por que se pagou esse tanto. Não bloqueia.
  v_chave := public._medicao_chave(v_med.servico, v_med.unidade);
  SELECT sum(m.quantidade) INTO v_diario
  FROM public.obra_rdo_medicao m
  JOIN public.obra_rdo r ON r.id = m.rdo_id
  WHERE m.obra_id = v_med.obra_id AND m.empresa_id = v_empresa AND r.data <= v_med.medido_ate
    AND public._medicao_chave(m.item, m.unidade) = v_chave;
  v_diario := v_diario - COALESCE((
    SELECT sum(x.quantidade_aprovada) FROM public.obra_medicao_empreiteiro x
    WHERE x.obra_id = v_med.obra_id AND x.empresa_id = v_empresa AND x.lancamento_id IS NOT NULL
      AND public._medicao_chave(x.servico, x.unidade) = v_chave
  ), 0);

  v_lanc := public.rpc_obra_despesa_salvar(
    p_obra_id => v_med.obra_id, p_data => p_data,
    p_descricao => btrim(v_med.servico) || ' · medição até ' || to_char(v_med.medido_ate, 'DD/MM/YYYY'),
    p_valor => v_valor, p_obra_frente_id => v_med.obra_frente_id, p_fornecedor_id => v_med.fornecedor_id,
    p_pago_por => p_pago_por, p_confirmada_portal => p_confirmada_portal,
    p_quantidade => p_quantidade, p_unidade => v_med.unidade
  );

  UPDATE public.obra_medicao_empreiteiro
  SET quantidade_aprovada = p_quantidade, quantidade_diario = v_diario, lancamento_id = v_lanc.id,
      aprovado_por = auth.uid(), aprovado_em = now()
  WHERE id = p_id;
  RETURN v_lanc.id;
END;
$$;
COMMENT ON FUNCTION public.rpc_obra_medicao_aprovar(uuid, numeric, date, text, boolean) IS
  'SPEC 218. Aprova a medição do empreiteiro e lança a despesa na conta da obra, na mesma transação.';
REVOKE ALL ON FUNCTION public.rpc_obra_medicao_aprovar(uuid, numeric, date, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_obra_medicao_aprovar(uuid, numeric, date, text, boolean) TO authenticated;

-- Excluir a despesa, por qualquer caminho, devolve a medição para conferência.
CREATE FUNCTION public.tg_reabrir_medicao_empreiteiro()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.obra_medicao_empreiteiro
  SET lancamento_id = NULL, quantidade_aprovada = NULL, quantidade_diario = NULL, aprovado_por = NULL, aprovado_em = NULL
  WHERE lancamento_id = NEW.id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_reabrir_medicao_empreiteiro() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_reabrir_medicao_empreiteiro AFTER UPDATE OF deleted_at ON public.obra_conta_lancamento
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION public.tg_reabrir_medicao_empreiteiro();

NOTIFY pgrst, 'reload schema';
