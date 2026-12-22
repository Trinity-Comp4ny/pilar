-- SPEC 203: o cliente informa pelo portal que pagou uma parcela, com comprovante, e o
-- escritório confere. A baixa continua sendo do escritório: informar não muda a receita,
-- não mexe em saldo e não conta como recebido em lugar nenhum até alguém confirmar.

CREATE TABLE public.pagamentos_informados (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id         uuid NOT NULL REFERENCES public.empresas (id) ON DELETE CASCADE,
  receita_id         uuid NOT NULL REFERENCES public.receitas (id) ON DELETE CASCADE,
  cliente_id         uuid NOT NULL REFERENCES public.clientes (id) ON DELETE CASCADE,
  informado_por_nome text NOT NULL,
  data_pagamento     date NOT NULL,
  observacao         text CHECK (length(observacao) <= 500),
  comprovante_path   text NOT NULL,
  comprovante_nome   text NOT NULL,
  status             text NOT NULL DEFAULT 'em_analise' CHECK (status IN ('em_analise', 'confirmado', 'recusado')),
  motivo_recusa      text CHECK (length(motivo_recusa) <= 500),
  decidido_por       uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  decidido_em        timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pagamentos_informados_recusa_tem_motivo CHECK (status <> 'recusado' OR motivo_recusa IS NOT NULL)
);
COMMENT ON TABLE public.pagamentos_informados IS
  'Pagamento que o cliente informou no portal, com comprovante. Só vira recebimento quando o escritório confirma (SPEC 203).';

-- Um por vez em conferência: o cliente só reenvia depois da recusa.
CREATE UNIQUE INDEX uq_pagamentos_informados_em_analise ON public.pagamentos_informados (receita_id)
  WHERE status = 'em_analise';
CREATE INDEX idx_pagamentos_informados_receita ON public.pagamentos_informados (receita_id, created_at DESC);
CREATE INDEX idx_pagamentos_informados_empresa ON public.pagamentos_informados (empresa_id, status);
CREATE INDEX idx_pagamentos_informados_cliente ON public.pagamentos_informados (cliente_id);
CREATE INDEX idx_pagamentos_informados_decidido_por ON public.pagamentos_informados (decidido_por);

ALTER TABLE public.pagamentos_informados ENABLE ROW LEVEL SECURITY;
CREATE POLICY pagamentos_informados_select ON public.pagamentos_informados
  FOR SELECT TO authenticated
  USING (empresa_id = public.get_user_empresa_id() AND public.can_view_financeiro());

-- Só leitura pela API: quem grava são as funções abaixo.
REVOKE ALL ON public.pagamentos_informados FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pagamentos_informados TO authenticated;
GRANT ALL ON public.pagamentos_informados TO service_role;

CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR UPDATE OR DELETE ON public.pagamentos_informados
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();

-- Comprovante traz dado bancário: bucket privado, lido só por quem vê o financeiro. Quem
-- grava é a edge function portal-informar-pagamento (service_role), então não há INSERT.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('comprovantes-pagamento', 'comprovantes-pagamento', false, 10485760,
        ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY comprovantes_pagamento_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'comprovantes-pagamento'
    AND (storage.foldername(name))[1] = public.get_user_empresa_id_text()
    AND public.can_view_financeiro()
  );

-- Tudo de dinheiro que o portal mostra, de todos os projetos do cliente numa consulta só: o
-- início e a página do projeto leem daqui, para nunca discordarem sobre o que está pendente.
CREATE FUNCTION public.portal_financeiro(p_token text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_session json;
  v_cliente uuid;
  v_empresa uuid;
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  v_cliente := (v_session->>'cliente_id')::uuid;
  v_empresa := (v_session->>'empresa_id')::uuid;

  RETURN json_build_object(
    'pix_chave', (SELECT nullif(btrim(e.pix_chave), '') FROM public.empresas e WHERE e.id = v_empresa),
    'pix_instrucoes', (SELECT nullif(btrim(e.pix_instrucoes), '') FROM public.empresas e WHERE e.id = v_empresa),
    'propostas', COALESCE((
      SELECT json_agg(json_build_object('projeto_id', p.id, 'projeto_nome', p.nome) ORDER BY p.nome)
      FROM public.projetos p
      WHERE p.cliente_id = v_cliente AND p.empresa_id = v_empresa AND p.deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM public.propostas pr WHERE pr.projeto_id = p.id AND pr.empresa_id = p.empresa_id
          AND pr.status = 'enviada' AND pr.deleted_at IS NULL)
    ), '[]'::json),
    'parcelas', COALESCE((
      SELECT json_agg(json_build_object(
        'id', r.id, 'projeto_id', p.id, 'projeto_nome', p.nome, 'descricao', r.descricao, 'valor', r.valor,
        'data_vencimento', r.data_vencimento, 'data_recebimento', r.data_recebimento, 'status', r.status,
        'informe', CASE WHEN i.id IS NOT NULL THEN json_build_object(
          'status', i.status, 'data_pagamento', i.data_pagamento, 'enviado_em', i.created_at,
          'motivo_recusa', i.motivo_recusa) END
      ) ORDER BY r.data_vencimento ASC NULLS LAST, r.id)
      FROM public.receitas r
      JOIN public.projetos p ON p.id = r.projeto_id AND p.empresa_id = r.empresa_id AND p.deleted_at IS NULL
      LEFT JOIN LATERAL (
        SELECT x.* FROM public.pagamentos_informados x WHERE x.receita_id = r.id ORDER BY x.created_at DESC LIMIT 1
      ) i ON true
      WHERE p.cliente_id = v_cliente AND p.empresa_id = v_empresa
        AND r.deleted_at IS NULL AND r.status IS DISTINCT FROM 'Cancelado'
    ), '[]'::json)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.portal_financeiro(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_financeiro(text) TO anon, authenticated, service_role;

-- Chamada só pela edge function, que valida o arquivo e o guarda antes. A sessão é conferida
-- de novo aqui: a parcela precisa ser de um projeto do cliente dono do token.
CREATE FUNCTION public.portal_registrar_pagamento_informado(
  p_token text, p_receita uuid, p_data_pagamento date, p_observacao text,
  p_comprovante_path text, p_comprovante_nome text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_session json;
  v_receita public.receitas%ROWTYPE;
  v_id uuid;
BEGIN
  v_session := public.portal_verify_session_readonly(p_token);
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  IF p_data_pagamento IS NULL OR p_data_pagamento > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'A data do pagamento não pode ser no futuro';
  END IF;

  SELECT r.* INTO v_receita FROM public.receitas r
    JOIN public.projetos p ON p.id = r.projeto_id AND p.empresa_id = r.empresa_id AND p.deleted_at IS NULL
    WHERE r.id = p_receita AND p.cliente_id = (v_session->>'cliente_id')::uuid
      AND p.empresa_id = (v_session->>'empresa_id')::uuid AND r.deleted_at IS NULL
    FOR UPDATE OF r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Parcela não encontrada'; END IF;
  IF v_receita.status IS NULL OR v_receita.status NOT IN ('Pendente', 'Atrasado') THEN
    RAISE EXCEPTION 'Esta parcela não está em aberto';
  END IF;
  IF EXISTS (SELECT 1 FROM public.pagamentos_informados WHERE receita_id = p_receita AND status = 'em_analise') THEN
    RAISE EXCEPTION 'O escritório já está conferindo o comprovante desta parcela';
  END IF;

  INSERT INTO public.pagamentos_informados (empresa_id, receita_id, cliente_id, informado_por_nome,
    data_pagamento, observacao, comprovante_path, comprovante_nome)
  VALUES (v_receita.empresa_id, p_receita, (v_session->>'cliente_id')::uuid, v_session->>'nome',
    p_data_pagamento, nullif(btrim(p_observacao), ''), p_comprovante_path, p_comprovante_nome)
  RETURNING id INTO v_id;

  PERFORM public.notificar(
    v_receita.empresa_id, public._notif_ve_financeiro(v_receita.empresa_id),
    'pagamento_informado', 'financeiro', 'high',
    'Cliente informou pagamento: ' || v_receita.descricao,
    (v_session->>'nome') || ' enviou o comprovante, pago em ' || to_char(p_data_pagamento, 'DD/MM/YYYY')
      || '. Confira e confirme o recebimento.',
    -- Referência no envio: o reenvio depois de uma recusa avisa de novo.
    'pagamento_informado', v_id, '/gestao/financeiro?tab=lancamentos&lancamento=' || p_receita);
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.portal_registrar_pagamento_informado(text, uuid, date, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_registrar_pagamento_informado(text, uuid, date, text, text, text)
  TO service_role;

-- Qualquer baixa encerra a conferência: a daqui, a da lista, a do lote ou a da conciliação.
-- Desfazer a baixa devolve o comprovante para conferir: o cliente já fez a parte dele.
CREATE FUNCTION public.tg_receita_recebida_encerra_informe()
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
      WHERE status = 'confirmado'
        AND id = (SELECT i.id FROM public.pagamentos_informados i
          WHERE i.receita_id = NEW.id ORDER BY i.created_at DESC LIMIT 1);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_receita_recebida_encerra_informe() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tr_receita_recebida_encerra_informe AFTER UPDATE OF status ON public.receitas
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.tg_receita_recebida_encerra_informe();

CREATE FUNCTION public.rpc_decidir_pagamento_informado(
  p_id uuid, p_confirmar boolean, p_data date DEFAULT NULL, p_conta uuid DEFAULT NULL, p_motivo text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_receita public.receitas%ROWTYPE;
  v_informe public.pagamentos_informados%ROWTYPE;
  v_data date;
BEGIN
  IF auth.uid() IS NULL OR seguranca.eh_app_externo() OR NOT public.can_view_financeiro()
    OR NOT public.user_has_feature('financeiro', 'editor') THEN
    RAISE EXCEPTION 'Sem permissão para conferir pagamento' USING ERRCODE = '42501';
  END IF;

  -- Trava a receita antes do informe, na mesma ordem da baixa comum.
  SELECT r.* INTO v_receita FROM public.receitas r
    WHERE r.id = (SELECT i.receita_id FROM public.pagamentos_informados i WHERE i.id = p_id AND i.empresa_id = v_empresa)
      AND r.empresa_id = v_empresa AND r.deleted_at IS NULL
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pagamento informado não encontrado'; END IF;
  SELECT i.* INTO v_informe FROM public.pagamentos_informados i WHERE i.id = p_id FOR UPDATE;
  IF v_informe.status <> 'em_analise' THEN RAISE EXCEPTION 'Este pagamento já foi conferido'; END IF;

  IF p_confirmar IS NOT TRUE THEN
    IF nullif(btrim(p_motivo), '') IS NULL OR length(p_motivo) > 500 THEN
      RAISE EXCEPTION 'Explique ao cliente o motivo, em até 500 caracteres';
    END IF;
    UPDATE public.pagamentos_informados
      SET status = 'recusado', motivo_recusa = btrim(p_motivo), decidido_por = auth.uid(), decidido_em = now()
      WHERE id = p_id;
    RETURN;
  END IF;

  IF v_receita.status IS NULL OR v_receita.status NOT IN ('Pendente', 'Atrasado') THEN
    RAISE EXCEPTION 'Esta parcela não está em aberto';
  END IF;
  v_data := COALESCE(p_data, v_informe.data_pagamento);
  IF v_data > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'A data do recebimento não pode ser no futuro';
  END IF;
  -- Sem a conta o saldo não bate com o banco: mesma regra da baixa comum.
  IF v_receita.conta_id IS NULL AND NOT EXISTS (
    SELECT 1 FROM public.contas c WHERE c.id = p_conta AND c.empresa_id = v_empresa AND c.deleted_at IS NULL
  ) THEN RAISE EXCEPTION 'Escolha a conta em que o dinheiro entrou'; END IF;

  -- O informe vira "confirmado" pelo trigger da baixa.
  UPDATE public.receitas
    SET status = 'Recebido', data_recebimento = v_data, conta_id = COALESCE(conta_id, p_conta)
    WHERE id = v_receita.id;
END;
$$;
REVOKE ALL ON FUNCTION public.rpc_decidir_pagamento_informado(uuid, boolean, date, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_decidir_pagamento_informado(uuid, boolean, date, uuid, text) TO authenticated;
