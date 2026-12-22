-- SPEC 200: relatório semanal da obra ao cliente. É a mesma atualização da SPEC 184 (rascunho único,
-- a pessoa revisa e publica, publicada não muda), agora também por obra, e com o momento em que o
-- cliente abriu.
ALTER TABLE public.projeto_atualizacoes
  ALTER COLUMN projeto_id DROP NOT NULL,
  ADD COLUMN obra_id uuid REFERENCES public.obras(id) ON DELETE CASCADE,
  ADD COLUMN vista_em timestamptz,
  ADD CONSTRAINT projeto_atualizacoes_um_destino CHECK (num_nonnulls(projeto_id, obra_id) = 1);
CREATE UNIQUE INDEX projeto_atualizacoes_um_rascunho_obra ON public.projeto_atualizacoes (obra_id)
  WHERE publicada_em IS NULL AND obra_id IS NOT NULL;
CREATE INDEX projeto_atualizacoes_obra ON public.projeto_atualizacoes (obra_id, publicada_em DESC);
COMMENT ON COLUMN public.projeto_atualizacoes.vista_em IS
  'Primeira vez que o cliente abriu no portal. A prévia do escritório (SPEC 199) não conta.';

CREATE FUNCTION public.obra_relatorio_salvar(p_obra uuid, p_texto text, p_publicar boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_no_portal boolean;
  v_id uuid;
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('portal_cliente', 'editor') THEN
    RAISE EXCEPTION 'sem permissão para escrever ao cliente' USING ERRCODE = '42501';
  END IF;
  SELECT o.modelo_cobranca = 'administracao' AND o.visivel_portal AND o.cliente_id IS NOT NULL INTO v_no_portal
  FROM public.obras o WHERE o.id = p_obra AND o.empresa_id = v_empresa AND o.deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'obra não encontrada' USING ERRCODE = '42501'; END IF;
  IF btrim(COALESCE(p_texto, '')) = '' THEN RAISE EXCEPTION 'Escreva o texto do relatório'; END IF;
  IF length(btrim(p_texto)) > 4000 THEN RAISE EXCEPTION 'O texto passa de 4.000 caracteres'; END IF;
  IF p_publicar AND NOT COALESCE(v_no_portal, false) THEN
    RAISE EXCEPTION 'Esta obra não aparece no portal do cliente';
  END IF;

  INSERT INTO public.projeto_atualizacoes AS a (empresa_id, obra_id, texto)
  VALUES (v_empresa, p_obra, btrim(p_texto))
  ON CONFLICT (obra_id) WHERE publicada_em IS NULL AND obra_id IS NOT NULL
  DO UPDATE SET texto = EXCLUDED.texto, atualizada_em = now()
  RETURNING a.id INTO v_id;

  IF p_publicar THEN
    UPDATE public.projeto_atualizacoes a
    SET publicada_em = now(), publicada_por = auth.uid(),
        publicada_por_nome = (SELECT NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '')
                              FROM public.profiles pr WHERE pr.id = auth.uid())
    WHERE a.id = v_id;
  END IF;
  RETURN v_id;
END;
$$;

-- Igual à da SPEC 184, agora marcando a primeira vez que o cliente viu.
CREATE OR REPLACE FUNCTION public.portal_listar_atualizacoes(p_token text, p_projeto_id uuid)
RETURNS TABLE (id uuid, texto text, publicada_em timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session json := public.portal_sessao_leitura(p_token);
BEGIN
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.projetos p WHERE p.id = p_projeto_id AND p.deleted_at IS NULL
    AND p.cliente_id = (v_session->>'cliente_id')::uuid AND p.empresa_id = (v_session->>'empresa_id')::uuid) THEN
    RETURN;
  END IF;
  IF v_session->>'previa' IS NULL THEN
    UPDATE public.projeto_atualizacoes a SET vista_em = now()
    WHERE a.projeto_id = p_projeto_id AND a.publicada_em IS NOT NULL AND a.retirada_em IS NULL AND a.vista_em IS NULL;
  END IF;
  RETURN QUERY
    SELECT a.id, a.texto, a.publicada_em FROM public.projeto_atualizacoes a
    WHERE a.projeto_id = p_projeto_id AND a.empresa_id = (v_session->>'empresa_id')::uuid
      AND a.publicada_em IS NOT NULL AND a.retirada_em IS NULL
    ORDER BY a.publicada_em DESC, a.id
    LIMIT 20;
END;
$$;

-- Mesmo portão de get_cliente_obra_detail: obra do cliente da sessão, em administração e visível.
CREATE FUNCTION public.portal_listar_relatorios_obra(p_token text, p_obra_id uuid)
RETURNS TABLE (id uuid, texto text, publicada_em timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session json := public.portal_sessao_leitura(p_token);
BEGIN
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.obras o WHERE o.id = p_obra_id AND o.deleted_at IS NULL
    AND o.cliente_id = (v_session->>'cliente_id')::uuid AND o.empresa_id = (v_session->>'empresa_id')::uuid
    AND o.modelo_cobranca = 'administracao' AND o.visivel_portal) THEN
    RETURN;
  END IF;
  IF v_session->>'previa' IS NULL THEN
    UPDATE public.projeto_atualizacoes a SET vista_em = now()
    WHERE a.obra_id = p_obra_id AND a.publicada_em IS NOT NULL AND a.retirada_em IS NULL AND a.vista_em IS NULL;
  END IF;
  RETURN QUERY
    SELECT a.id, a.texto, a.publicada_em FROM public.projeto_atualizacoes a
    WHERE a.obra_id = p_obra_id AND a.empresa_id = (v_session->>'empresa_id')::uuid
      AND a.publicada_em IS NOT NULL AND a.retirada_em IS NULL
    ORDER BY a.publicada_em DESC, a.id
    LIMIT 20;
END;
$$;

REVOKE ALL ON FUNCTION public.obra_relatorio_salvar(uuid, text, boolean),
  public.portal_listar_relatorios_obra(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.obra_relatorio_salvar(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.portal_listar_relatorios_obra(text, uuid) TO anon, authenticated;
