-- SPEC 184: atualização ao cliente, escrita com o que está confirmado, revisada e publicada no portal por uma pessoa.
CREATE TABLE public.projeto_atualizacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  projeto_id uuid NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  texto text NOT NULL CHECK (btrim(texto) <> '' AND length(texto) <= 4000),
  criada_em timestamptz NOT NULL DEFAULT now(),
  atualizada_em timestamptz NOT NULL DEFAULT now(),
  publicada_em timestamptz,
  publicada_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  publicada_por_nome text,
  retirada_em timestamptz,
  CHECK (retirada_em IS NULL OR publicada_em IS NOT NULL)
);
CREATE UNIQUE INDEX projeto_atualizacoes_um_rascunho ON public.projeto_atualizacoes (projeto_id) WHERE publicada_em IS NULL;
CREATE INDEX projeto_atualizacoes_projeto ON public.projeto_atualizacoes (projeto_id, publicada_em DESC);
CREATE INDEX projeto_atualizacoes_empresa ON public.projeto_atualizacoes (empresa_id);
CREATE INDEX projeto_atualizacoes_autor ON public.projeto_atualizacoes (publicada_por);

ALTER TABLE public.projeto_atualizacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY projeto_atualizacoes_select ON public.projeto_atualizacoes FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('portal_cliente', 'viewer')));
REVOKE ALL ON public.projeto_atualizacoes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.projeto_atualizacoes TO authenticated;
GRANT ALL ON public.projeto_atualizacoes TO service_role;

-- Guarda o rascunho (um por projeto) ou publica. Publicada não muda: corrige-se retirando e publicando outra.
CREATE FUNCTION public.projeto_atualizacao_salvar(p_projeto uuid, p_texto text, p_publicar boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_id uuid;
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('portal_cliente', 'editor') THEN
    RAISE EXCEPTION 'sem permissão para escrever ao cliente' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.projetos p
    WHERE p.id = p_projeto AND p.empresa_id = v_empresa AND p.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'projeto não encontrado' USING ERRCODE = '42501';
  END IF;
  IF btrim(COALESCE(p_texto, '')) = '' THEN RAISE EXCEPTION 'Escreva o texto da atualização'; END IF;
  IF length(btrim(p_texto)) > 4000 THEN RAISE EXCEPTION 'O texto passa de 4.000 caracteres'; END IF;

  INSERT INTO public.projeto_atualizacoes AS a (empresa_id, projeto_id, texto)
  VALUES (v_empresa, p_projeto, btrim(p_texto))
  ON CONFLICT (projeto_id) WHERE publicada_em IS NULL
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

CREATE FUNCTION public.projeto_atualizacao_retirar(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('portal_cliente', 'editor') THEN
    RAISE EXCEPTION 'sem permissão para escrever ao cliente' USING ERRCODE = '42501';
  END IF;
  UPDATE public.projeto_atualizacoes a SET retirada_em = now()
  WHERE a.id = p_id AND a.empresa_id = public.get_user_empresa_id()
    AND a.publicada_em IS NOT NULL AND a.retirada_em IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'atualização não encontrada' USING ERRCODE = '42501'; END IF;
END;
$$;

-- Portal: só o cliente dono do projeto, só o que está publicado. Não devolve quem escreveu.
CREATE FUNCTION public.portal_listar_atualizacoes(p_token text, p_projeto_id uuid)
RETURNS TABLE (id uuid, texto text, publicada_em timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session json := public.portal_verify_session_readonly(p_token);
BEGIN
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  RETURN QUERY
    SELECT a.id, a.texto, a.publicada_em
    FROM public.projeto_atualizacoes a
    JOIN public.projetos p ON p.id = a.projeto_id AND p.empresa_id = a.empresa_id AND p.deleted_at IS NULL
    WHERE a.projeto_id = p_projeto_id AND p.cliente_id = (v_session->>'cliente_id')::uuid
      AND p.empresa_id = (v_session->>'empresa_id')::uuid
      AND a.publicada_em IS NOT NULL AND a.retirada_em IS NULL
    ORDER BY a.publicada_em DESC, a.id
    LIMIT 20;
END;
$$;

REVOKE ALL ON FUNCTION public.projeto_atualizacao_salvar(uuid, text, boolean),
  public.projeto_atualizacao_retirar(uuid), public.portal_listar_atualizacoes(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.projeto_atualizacao_salvar(uuid, text, boolean),
  public.projeto_atualizacao_retirar(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.portal_listar_atualizacoes(text, uuid) TO anon, authenticated;
