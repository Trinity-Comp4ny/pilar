-- SPEC 188: lista mestra do projeto. Cada documento tem versões; só uma fica liberada, e é a única que o cliente vê.
CREATE FUNCTION public._coordena_projetos()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT NOT seguranca.eh_app_externo() AND public.user_has_feature('projetos', 'editor') AND EXISTS (
    SELECT 1 FROM public.profiles pr
    WHERE pr.id = auth.uid() AND pr.role IN ('admin', 'ultra_admin', 'owner', 'coordenador'));
$$;

CREATE TABLE public.documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  projeto_id uuid NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  codigo text NOT NULL CHECK (btrim(codigo) <> '' AND length(codigo) <= 60),
  titulo text NOT NULL CHECK (btrim(titulo) <> '' AND length(titulo) <= 200),
  disciplina_id uuid REFERENCES public.projeto_disciplinas(id) ON DELETE SET NULL,
  para_cliente boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX documentos_codigo ON public.documentos (projeto_id, lower(codigo));
CREATE INDEX documentos_empresa ON public.documentos (empresa_id);
CREATE INDEX documentos_disciplina ON public.documentos (disciplina_id);

CREATE TABLE public.documento_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id uuid NOT NULL REFERENCES public.documentos(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  revisao text NOT NULL CHECK (btrim(revisao) <> '' AND length(revisao) <= 20),
  url text NOT NULL CHECK (url ~* '^https://[^[:space:]]+$' AND length(url) <= 2000),
  descricao text CHECK (length(descricao) <= 1000),
  situacao text NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'em_revisao', 'liberada', 'reprovada', 'substituida')),
  motivo text CHECK (length(motivo) <= 1000),
  enviada_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  enviada_por_nome text,
  criada_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  decidida_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decidida_por_nome text,
  decidida_em timestamptz
);
CREATE UNIQUE INDEX documento_versoes_revisao ON public.documento_versoes (documento_id, lower(revisao));
CREATE UNIQUE INDEX documento_versoes_uma_liberada ON public.documento_versoes (documento_id) WHERE situacao = 'liberada';
CREATE INDEX documento_versoes_empresa ON public.documento_versoes (empresa_id);
CREATE INDEX documento_versoes_enviada_por ON public.documento_versoes (enviada_por);
CREATE INDEX documento_versoes_decidida_por ON public.documento_versoes (decidida_por);

ALTER TABLE public.documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documento_versoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY documentos_select ON public.documentos FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('projetos', 'viewer')));
CREATE POLICY documento_versoes_select ON public.documento_versoes FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('projetos', 'viewer')));
REVOKE ALL ON public.documentos, public.documento_versoes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.documentos, public.documento_versoes TO authenticated;
GRANT ALL ON public.documentos, public.documento_versoes TO service_role;

CREATE FUNCTION public.documento_salvar(p_projeto uuid, p_codigo text, p_titulo text, p_disciplina uuid DEFAULT NULL, p_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_id uuid;
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') OR NOT EXISTS (
    SELECT 1 FROM public.projetos p WHERE p.id = p_projeto AND p.empresa_id = v_empresa AND p.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'projeto não encontrado ou sem permissão' USING ERRCODE = '42501';
  END IF;
  IF p_disciplina IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.projeto_disciplinas d WHERE d.id = p_disciplina AND d.projeto_id = p_projeto) THEN
    RAISE EXCEPTION 'disciplina fora do projeto' USING ERRCODE = '42501';
  END IF;
  IF btrim(COALESCE(p_codigo, '')) = '' OR btrim(COALESCE(p_titulo, '')) = '' THEN
    RAISE EXCEPTION 'Informe o código e o título';
  END IF;
  IF EXISTS (SELECT 1 FROM public.documentos d WHERE d.projeto_id = p_projeto AND lower(d.codigo) = lower(btrim(p_codigo))
    AND d.id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'Já existe um documento com esse código neste projeto';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.documentos (empresa_id, projeto_id, codigo, titulo, disciplina_id)
    VALUES (v_empresa, p_projeto, btrim(p_codigo), btrim(p_titulo), p_disciplina) RETURNING id INTO v_id;
  ELSE
    UPDATE public.documentos d SET codigo = btrim(p_codigo), titulo = btrim(p_titulo), disciplina_id = p_disciplina
    WHERE d.id = p_id AND d.projeto_id = p_projeto AND d.empresa_id = v_empresa RETURNING d.id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'documento não encontrado' USING ERRCODE = '42501'; END IF;
  END IF;
  RETURN v_id;
END;
$$;

-- Versão não se edita: corrige-se com outra. O arquivo continua na origem; aqui fica o endereço.
CREATE FUNCTION public.documento_versao_adicionar(p_documento uuid, p_revisao text, p_url text, p_descricao text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_id uuid;
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.documentos d JOIN public.projetos p ON p.id = d.projeto_id AND p.deleted_at IS NULL
  WHERE d.id = p_documento AND d.empresa_id = v_empresa FOR UPDATE OF d;
  IF NOT FOUND THEN RAISE EXCEPTION 'documento não encontrado' USING ERRCODE = '42501'; END IF;
  IF btrim(COALESCE(p_revisao, '')) = '' THEN RAISE EXCEPTION 'Informe a revisão, como R01'; END IF;
  IF btrim(COALESCE(p_url, '')) !~* '^https://[^[:space:]]+$' THEN RAISE EXCEPTION 'Cole o endereço completo do arquivo, com https://'; END IF;
  IF EXISTS (SELECT 1 FROM public.documento_versoes x WHERE x.documento_id = p_documento AND lower(x.revisao) = lower(btrim(p_revisao))) THEN
    RAISE EXCEPTION 'Este documento já tem a revisão %', btrim(p_revisao);
  END IF;
  INSERT INTO public.documento_versoes (documento_id, empresa_id, revisao, url, descricao, enviada_por, enviada_por_nome)
  VALUES (p_documento, v_empresa, btrim(p_revisao), btrim(p_url), NULLIF(btrim(COALESCE(p_descricao, '')), ''), auth.uid(),
    (SELECT NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '') FROM public.profiles pr WHERE pr.id = auth.uid()))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- enviar (quem edita) manda para revisão; liberar e reprovar são da coordenação. Liberar substitui a liberada anterior.
CREATE FUNCTION public.documento_versao_mover(p_id uuid, p_acao text, p_motivo text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v record;
  v_dest uuid[];
  v_nome text;
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor')
    OR (p_acao <> 'enviar' AND NOT public._coordena_projetos()) THEN
    RAISE EXCEPTION 'Só a coordenação libera ou reprova' USING ERRCODE = '42501';
  END IF;
  SELECT x.id, x.documento_id, x.situacao, x.revisao, x.enviada_por, d.projeto_id, d.codigo, d.disciplina_id, p.nome AS projeto INTO v
  FROM public.documento_versoes x JOIN public.documentos d ON d.id = x.documento_id
  JOIN public.projetos p ON p.id = d.projeto_id AND p.deleted_at IS NULL
  WHERE x.id = p_id AND x.empresa_id = v_empresa FOR UPDATE OF d, x;
  IF NOT FOUND THEN RAISE EXCEPTION 'versão não encontrada' USING ERRCODE = '42501'; END IF;
  IF p_acao NOT IN ('enviar', 'liberar', 'reprovar') THEN RAISE EXCEPTION 'ação desconhecida' USING ERRCODE = '22023'; END IF;
  IF v.situacao <> (CASE p_acao WHEN 'enviar' THEN 'rascunho' ELSE 'em_revisao' END) THEN
    RAISE EXCEPTION 'A situação mudou. Atualize e tente de novo.';
  END IF;
  IF p_acao = 'reprovar' AND btrim(COALESCE(p_motivo, '')) = '' THEN RAISE EXCEPTION 'Escreva o motivo da reprovação'; END IF;

  IF p_acao = 'enviar' AND v.disciplina_id IS NULL THEN RAISE EXCEPTION 'Defina a disciplina antes de enviar para revisão'; END IF;

  IF p_acao = 'enviar' THEN
    UPDATE public.documento_versoes x SET situacao = 'em_revisao' WHERE x.id = p_id;
    v_dest := public._notif_gestao_operacional(v_empresa);
  ELSE
    SELECT NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '') INTO v_nome FROM public.profiles pr WHERE pr.id = auth.uid();
    IF p_acao = 'liberar' THEN
      UPDATE public.documento_versoes x SET situacao = 'substituida' WHERE x.documento_id = v.documento_id AND x.situacao = 'liberada';
    END IF;
    UPDATE public.documento_versoes x SET situacao = CASE p_acao WHEN 'liberar' THEN 'liberada' ELSE 'reprovada' END,
      motivo = NULLIF(btrim(COALESCE(p_motivo, '')), ''), decidida_por = auth.uid(), decidida_por_nome = v_nome, decidida_em = now()
    WHERE x.id = p_id;
    v_dest := ARRAY[v.enviada_por];
  END IF;

  SELECT array_agg(pr.id) INTO v_dest FROM public.profiles pr
  WHERE pr.id = ANY (v_dest) AND pr.empresa_id = v_empresa AND pr.desativado_em IS NULL AND pr.id <> auth.uid();
  PERFORM public.notificar(v_empresa, v_dest, 'documento_' || p_acao, 'projeto', 'medium',
    v.codigo || ' ' || v.revisao || CASE p_acao WHEN 'enviar' THEN ' para revisar' WHEN 'liberar' THEN ' liberada' ELSE ' reprovada' END,
    v.projeto, 'documento_versao', p_id, '/projetos/' || v.projeto_id || '#documentos');
END;
$$;

CREATE FUNCTION public.documento_mostrar_cliente(p_id uuid, p_mostrar boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public._coordena_projetos() THEN RAISE EXCEPTION 'Só a coordenação publica no portal' USING ERRCODE = '42501'; END IF;
  UPDATE public.documentos d SET para_cliente = p_mostrar WHERE d.id = p_id AND d.empresa_id = public.get_user_empresa_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'documento não encontrado' USING ERRCODE = '42501'; END IF;
END;
$$;

CREATE FUNCTION public.documento_excluir(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public._coordena_projetos() THEN RAISE EXCEPTION 'Só a coordenação apaga documento' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.documentos d WHERE d.id = p_id AND d.empresa_id = public.get_user_empresa_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'documento não encontrado' USING ERRCODE = '42501'; END IF;
END;
$$;

-- Portal: só o cliente dono, só documento marcado para ele e só a versão liberada.
CREATE FUNCTION public.portal_listar_documentos(p_token text, p_projeto_id uuid)
RETURNS TABLE (id uuid, codigo text, titulo text, disciplina text, revisao text, url text, liberada_em timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_session json := public.portal_verify_session_readonly(p_token);
BEGIN
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  RETURN QUERY
    SELECT d.id, d.codigo, d.titulo, pd.nome, x.revisao, x.url, x.decidida_em
    FROM public.documentos d
    JOIN public.documento_versoes x ON x.documento_id = d.id AND x.situacao = 'liberada'
    JOIN public.projetos p ON p.id = d.projeto_id AND p.empresa_id = d.empresa_id AND p.deleted_at IS NULL
    LEFT JOIN public.projeto_disciplinas pd ON pd.id = d.disciplina_id
    WHERE d.projeto_id = p_projeto_id AND d.para_cliente AND p.cliente_id = (v_session->>'cliente_id')::uuid
      AND p.empresa_id = (v_session->>'empresa_id')::uuid
    ORDER BY d.codigo;
END;
$$;

REVOKE ALL ON FUNCTION public._coordena_projetos(), public.documento_salvar(uuid, text, text, uuid, uuid),
  public.documento_versao_adicionar(uuid, text, text, text), public.documento_versao_mover(uuid, text, text),
  public.documento_mostrar_cliente(uuid, boolean), public.documento_excluir(uuid),
  public.portal_listar_documentos(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.documento_salvar(uuid, text, text, uuid, uuid),
  public.documento_versao_adicionar(uuid, text, text, text), public.documento_versao_mover(uuid, text, text),
  public.documento_mostrar_cliente(uuid, boolean), public.documento_excluir(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.portal_listar_documentos(text, uuid) TO anon, authenticated;
