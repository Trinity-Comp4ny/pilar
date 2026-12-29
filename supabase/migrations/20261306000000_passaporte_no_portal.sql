-- SPEC 222: o passaporte da obra no portal do cliente. O escritório envia uma cópia; o que ele mexe depois só chega ao
-- cliente no próximo envio. Uma linha por obra: enviar de novo troca a cópia, tirar do portal apaga.

CREATE TABLE public.obra_passaporte_envio (
  obra_id          uuid PRIMARY KEY REFERENCES public.obras(id) ON DELETE CASCADE,
  empresa_id       uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  conteudo         jsonb NOT NULL,
  -- Só para o PDF: pavimentos, contornos e nomes. Nulo: obra sem planta lida.
  planta           jsonb,
  planta_lida_em   timestamptz,
  enviado_em       timestamptz NOT NULL DEFAULT now(),
  enviado_por      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  vista_em         timestamptz,
  vista_por_nome   text
);
CREATE INDEX idx_obra_passaporte_envio_empresa ON public.obra_passaporte_envio (empresa_id);
CREATE INDEX idx_obra_passaporte_envio_por ON public.obra_passaporte_envio (enviado_por);
COMMENT ON TABLE public.obra_passaporte_envio IS
  'SPEC 222. Cópia do passaporte que o cliente vê no portal. Só as funções abaixo gravam.';
COMMENT ON COLUMN public.obra_passaporte_envio.vista_em IS
  'Primeira vez que o cliente abriu esta versão. A prévia do escritório (SPEC 200) não conta.';

ALTER TABLE public.obra_passaporte_envio ENABLE ROW LEVEL SECURITY;
CREATE POLICY obra_passaporte_envio_select ON public.obra_passaporte_envio FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras')));
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.obra_passaporte_envio
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();
CREATE TRIGGER zz_mesma_empresa_obra_id BEFORE INSERT OR UPDATE ON public.obra_passaporte_envio
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('obra_id', 'obras', 'id');
REVOKE ALL ON public.obra_passaporte_envio FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.obra_passaporte_envio TO authenticated;
GRANT ALL ON public.obra_passaporte_envio TO service_role;

-- O passaporte como está agora, só com o que vai ao dono. Serve para enviar e para saber se mudou depois do envio.
-- Uso interno: quem chama já conferiu a empresa. Com a permissão de cada um, quem não vê Pessoas leria o responsável
-- vazio e a tela diria "mudou" para sempre.
CREATE FUNCTION public.obra_passaporte_conteudo(p_obra uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'obra', jsonb_build_object(
      'nome', o.nome, 'localizacao', o.localizacao, 'cidade', o.cidade,
      'data_fim_real', o.data_fim_real, 'data_fim_prevista', o.data_fim_prevista,
      'responsavel', (SELECT jsonb_build_object('nome', p.nome) FROM public.pessoas p WHERE p.id = o.responsavel_id)),
    'ambientes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'nome', a.nome, 'pavimento', a.pavimento, 'area_m2', a.area_m2, 'observacoes', a.observacoes)
        ORDER BY a.ordem, a.created_at, a.id)
      FROM public.obra_passaporte_ambiente a WHERE a.obra_id = o.id), '[]'::jsonb),
    'itens', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id, 'ambiente_id', i.ambiente_id, 'tipo', i.tipo, 'titulo', i.titulo, 'onde', i.onde,
        'referencia', i.referencia, 'responsavel', i.responsavel, 'contato', i.contato, 'frequencia', i.frequencia,
        'vale_ate', i.vale_ate)
        ORDER BY i.ordem, i.created_at, i.id)
      FROM public.obra_passaporte_item i WHERE i.obra_id = o.id), '[]'::jsonb),
    'fotos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', f.id, 'ambiente_id', f.ambiente_id, 'path', f.path, 'legenda', f.legenda,
        'registro', jsonb_build_object('data_registro', r.data_registro))
        ORDER BY f.ordem, f.created_at, f.id)
      FROM public.obra_passaporte_foto f JOIN public.obra_registro r ON r.id = f.registro_id
      WHERE f.obra_id = o.id), '[]'::jsonb))
  FROM public.obras o WHERE o.id = p_obra;
$$;

-- Situação do envio para a tela de montagem. Sem linha: a obra não existe para quem pergunta.
CREATE FUNCTION public.obra_passaporte_situacao(p_obra uuid)
RETURNS TABLE (no_portal boolean, enviado_em timestamptz, mudou boolean, planta_lida_em timestamptz,
               vista_em timestamptz, vista_por_nome text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT o.modelo_cobranca = 'administracao' AND o.visivel_portal AND o.cliente_id IS NOT NULL,
         e.enviado_em,
         e.obra_id IS NOT NULL AND e.conteudo IS DISTINCT FROM public.obra_passaporte_conteudo(o.id),
         e.planta_lida_em, e.vista_em, e.vista_por_nome
  FROM public.obras o LEFT JOIN public.obra_passaporte_envio e ON e.obra_id = o.id
  WHERE o.id = p_obra AND o.deleted_at IS NULL AND o.empresa_id = (SELECT public.get_user_empresa_id())
    AND (SELECT public.user_has_feature('obras'));
$$;

CREATE FUNCTION public.obra_passaporte_enviar(p_obra uuid, p_planta jsonb DEFAULT NULL, p_planta_lida_em timestamptz DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_no_portal boolean;
  v_conteudo jsonb;
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('portal_cliente', 'editor')
     OR NOT public.user_has_feature('obras') THEN
    RAISE EXCEPTION 'sem permissão para enviar ao cliente' USING ERRCODE = '42501';
  END IF;
  SELECT o.modelo_cobranca = 'administracao' AND o.visivel_portal AND o.cliente_id IS NOT NULL INTO v_no_portal
  FROM public.obras o WHERE o.id = p_obra AND o.empresa_id = v_empresa AND o.deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'obra não encontrada' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE(v_no_portal, false) THEN RAISE EXCEPTION 'Esta obra não aparece no portal do cliente'; END IF;
  IF p_planta IS NOT NULL AND (jsonb_typeof(p_planta) <> 'object' OR octet_length(p_planta::text) > 5000000) THEN
    RAISE EXCEPTION 'A planta não pôde ser enviada';
  END IF;

  v_conteudo := public.obra_passaporte_conteudo(p_obra);
  IF v_conteudo->'ambientes' = '[]'::jsonb AND v_conteudo->'itens' = '[]'::jsonb THEN
    RAISE EXCEPTION 'O passaporte ainda está vazio';
  END IF;

  INSERT INTO public.obra_passaporte_envio (obra_id, empresa_id, conteudo, planta, planta_lida_em, enviado_por)
  VALUES (p_obra, v_empresa, v_conteudo, p_planta, p_planta_lida_em, auth.uid())
  ON CONFLICT (obra_id) DO UPDATE SET
    conteudo = EXCLUDED.conteudo, planta = EXCLUDED.planta, planta_lida_em = EXCLUDED.planta_lida_em,
    enviado_em = now(), enviado_por = EXCLUDED.enviado_por, vista_em = NULL, vista_por_nome = NULL;
END;
$$;

CREATE FUNCTION public.obra_passaporte_retirar(p_obra uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('portal_cliente', 'editor')
     OR NOT public.user_has_feature('obras') THEN
    RAISE EXCEPTION 'sem permissão para tirar do portal' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.obra_passaporte_envio e WHERE e.obra_id = p_obra AND e.empresa_id = public.get_user_empresa_id();
END;
$$;

-- Mesmo portão de get_cliente_obra_detail: obra do cliente da sessão, em administração e visível. Nulo: nada enviado.
-- Foto cujo registro foi apagado depois do envio sai da cópia: o arquivo não existe mais.
CREATE FUNCTION public.portal_passaporte_obra(p_token text, p_obra_id uuid, p_com_planta boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session json := public.portal_sessao_leitura(p_token);
BEGIN
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  RETURN (
    SELECT jsonb_build_object(
      'conteudo', jsonb_set(e.conteudo, '{fotos}', COALESCE((
        SELECT jsonb_agg(f.foto ORDER BY f.n)
        FROM jsonb_array_elements(e.conteudo->'fotos') WITH ORDINALITY AS f(foto, n)
        WHERE EXISTS (SELECT 1 FROM public.obra_registro r
                      WHERE r.obra_id = e.obra_id AND f.foto->>'path' = ANY (r.fotos))), '[]'::jsonb)),
      'planta', CASE WHEN p_com_planta THEN e.planta END,
      'planta_lida_em', e.planta_lida_em,
      'enviado_em', e.enviado_em,
      'escritorio', jsonb_build_object('nome', em.nome, 'logo_url', em.logo_url))
    FROM public.obra_passaporte_envio e
    JOIN public.obras o ON o.id = e.obra_id
    JOIN public.empresas em ON em.id = e.empresa_id
    WHERE e.obra_id = p_obra_id AND o.deleted_at IS NULL
      AND o.cliente_id = (v_session->>'cliente_id')::uuid AND o.empresa_id = (v_session->>'empresa_id')::uuid
      AND o.modelo_cobranca = 'administracao' AND o.visivel_portal);
END;
$$;

-- O cliente abriu a aba. A prévia do escritório não entra por aqui: a sessão dela não é conta de cliente.
CREATE FUNCTION public.portal_passaporte_visto(p_token text, p_obra_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session json := public.portal_verify_session_readonly(p_token);
BEGIN
  IF v_session IS NULL THEN RETURN; END IF;
  UPDATE public.obra_passaporte_envio e SET vista_em = now(), vista_por_nome = v_session->>'nome'
  FROM public.obras o
  WHERE e.obra_id = p_obra_id AND o.id = e.obra_id AND e.vista_em IS NULL AND o.deleted_at IS NULL
    AND o.cliente_id = (v_session->>'cliente_id')::uuid AND o.empresa_id = (v_session->>'empresa_id')::uuid
    AND o.modelo_cobranca = 'administracao' AND o.visivel_portal;
END;
$$;

REVOKE ALL ON FUNCTION public.obra_passaporte_conteudo(uuid), public.obra_passaporte_situacao(uuid),
  public.obra_passaporte_enviar(uuid, jsonb, timestamptz), public.obra_passaporte_retirar(uuid),
  public.portal_passaporte_obra(text, uuid, boolean), public.portal_passaporte_visto(text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.obra_passaporte_situacao(uuid),
  public.obra_passaporte_enviar(uuid, jsonb, timestamptz), public.obra_passaporte_retirar(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.portal_passaporte_obra(text, uuid, boolean),
  public.portal_passaporte_visto(text, uuid) TO anon, authenticated;
