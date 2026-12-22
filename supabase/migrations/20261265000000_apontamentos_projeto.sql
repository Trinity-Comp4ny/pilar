-- SPEC 186: apontamentos técnicos do projeto. Pendência entre disciplinas com dono, prazo e histórico.
CREATE TABLE public.apontamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  projeto_id uuid NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  numero integer NOT NULL,
  titulo text NOT NULL CHECK (btrim(titulo) <> '' AND length(titulo) <= 200),
  descricao text CHECK (length(descricao) <= 4000),
  categoria text NOT NULL DEFAULT 'interferencia' CHECK (categoria IN
    ('interferencia', 'divergencia', 'falta_informacao', 'graficacao', 'definicao', 'pedido_cliente')),
  prioridade text NOT NULL DEFAULT 'media' CHECK (prioridade IN ('critica', 'alta', 'media', 'baixa')),
  situacao text NOT NULL DEFAULT 'aberto' CHECK (situacao IN
    ('aberto', 'em_analise', 'em_correcao', 'aguardando_validacao', 'resolvido', 'reaberto', 'cancelado')),
  local text CHECK (length(local) <= 200),
  evidencia text CHECK (length(evidencia) <= 300),
  responsavel_id uuid REFERENCES public.pessoas(id) ON DELETE SET NULL,
  prazo date,
  documento_versao_id uuid REFERENCES public.documento_versoes(id) ON DELETE SET NULL,
  criado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  resolvido_em timestamptz,
  UNIQUE (projeto_id, numero)
);
CREATE INDEX apontamentos_empresa ON public.apontamentos (empresa_id);
CREATE INDEX apontamentos_responsavel ON public.apontamentos (responsavel_id);
CREATE INDEX apontamentos_documento_versao ON public.apontamentos (documento_versao_id);
CREATE INDEX apontamentos_criado_por ON public.apontamentos (criado_por);

-- Cada disciplina envolvida responde pela sua parte.
CREATE TABLE public.apontamento_disciplinas (
  apontamento_id uuid NOT NULL REFERENCES public.apontamentos(id) ON DELETE CASCADE,
  disciplina_id uuid NOT NULL REFERENCES public.projeto_disciplinas(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  respondida_em timestamptz,
  PRIMARY KEY (apontamento_id, disciplina_id)
);
CREATE INDEX apontamento_disciplinas_disciplina ON public.apontamento_disciplinas (disciplina_id);
CREATE INDEX apontamento_disciplinas_empresa ON public.apontamento_disciplinas (empresa_id);

-- Histórico: só entra linha, nunca muda.
CREATE TABLE public.apontamento_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apontamento_id uuid NOT NULL REFERENCES public.apontamentos(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  acao text NOT NULL,
  detalhe text,
  comentario text CHECK (length(comentario) <= 2000),
  autor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  autor_nome text,
  criado_em timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX apontamento_eventos_apontamento ON public.apontamento_eventos (apontamento_id, criado_em);
CREATE INDEX apontamento_eventos_empresa ON public.apontamento_eventos (empresa_id);
CREATE INDEX apontamento_eventos_autor ON public.apontamento_eventos (autor_id);

ALTER TABLE public.apontamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apontamento_disciplinas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apontamento_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY apontamentos_select ON public.apontamentos FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('projetos', 'viewer')));
CREATE POLICY apontamento_disciplinas_select ON public.apontamento_disciplinas FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('projetos', 'viewer')));
CREATE POLICY apontamento_eventos_select ON public.apontamento_eventos FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('projetos', 'viewer')));
REVOKE ALL ON public.apontamentos, public.apontamento_disciplinas, public.apontamento_eventos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.apontamentos, public.apontamento_disciplinas, public.apontamento_eventos TO authenticated;
GRANT ALL ON public.apontamentos, public.apontamento_disciplinas, public.apontamento_eventos TO service_role;

CREATE FUNCTION public._apontamento_registrar(p_id uuid, p_empresa uuid, p_acao text, p_detalhe text, p_comentario text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.apontamento_eventos (apontamento_id, empresa_id, acao, detalhe, comentario, autor_id, autor_nome)
  SELECT p_id, p_empresa, p_acao, p_detalhe, NULLIF(btrim(COALESCE(p_comentario, '')), ''), auth.uid(),
         (SELECT NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '') FROM public.profiles pr WHERE pr.id = auth.uid());
$$;

-- Avisa quem precisa agir, menos quem acabou de agir. O motivo entra no tipo: aviso não lido de um não segura o de outro.
CREATE FUNCTION public._apontamento_avisar(p_id uuid, p_motivo text, p_titulo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v record;
  v_dest uuid[];
BEGIN
  SELECT a.empresa_id, a.projeto_id, a.titulo, a.numero, a.responsavel_id, a.prioridade, p.nome AS projeto INTO v
  FROM public.apontamentos a JOIN public.projetos p ON p.id = a.projeto_id WHERE a.id = p_id;
  IF p_motivo = 'validar' THEN
    v_dest := public._notif_gestao_operacional(v.empresa_id);
  ELSE
    SELECT array_agg(DISTINCT pe.profile_id) INTO v_dest FROM public.pessoas pe
    WHERE pe.empresa_id = v.empresa_id AND pe.deleted_at IS NULL AND pe.id = v.responsavel_id;
  END IF;
  SELECT array_agg(pr.id) INTO v_dest FROM public.profiles pr
  WHERE pr.id = ANY (v_dest) AND pr.empresa_id = v.empresa_id AND pr.desativado_em IS NULL
    AND pr.id IS DISTINCT FROM auth.uid();
  IF v_dest IS NULL THEN RETURN; END IF;
  PERFORM public.notificar(v.empresa_id, v_dest, 'apontamento_' || p_motivo, 'projeto',
    CASE WHEN v.prioridade = 'critica' THEN 'high' ELSE 'medium' END,
    p_titulo, v.titulo || ' · ' || v.projeto, 'apontamento', p_id,
    '/projetos/' || v.projeto_id || '#coordenacao');
END;
$$;

CREATE FUNCTION public.apontamento_salvar(p_projeto uuid, p_dados jsonb, p_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_antes public.apontamentos;
  v_id uuid;
  v_disc uuid[];
  v_resp uuid := NULLIF(p_dados->>'responsavel_id', '')::uuid;
  v_versao uuid := NULLIF(p_dados->>'documento_versao_id', '')::uuid;
  v_titulo text := btrim(COALESCE(p_dados->>'titulo', ''));
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'sem permissão para registrar apontamento' USING ERRCODE = '42501';
  END IF;
  -- A trava no projeto também serializa a numeração.
  PERFORM 1 FROM public.projetos p WHERE p.id = p_projeto AND p.empresa_id = v_empresa AND p.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'projeto não encontrado' USING ERRCODE = '42501'; END IF;
  IF v_titulo = '' THEN RAISE EXCEPTION 'Escreva um título para o apontamento'; END IF;

  SELECT array_agg(DISTINCT x::uuid) INTO v_disc FROM jsonb_array_elements_text(COALESCE(p_dados->'disciplinas', '[]')) x;
  IF v_disc IS NULL THEN RAISE EXCEPTION 'Escolha ao menos uma disciplina'; END IF;
  IF (SELECT count(*) FROM public.projeto_disciplinas d WHERE d.id = ANY (v_disc) AND d.projeto_id = p_projeto) <> cardinality(v_disc) THEN
    RAISE EXCEPTION 'disciplina fora do projeto' USING ERRCODE = '42501';
  END IF;
  IF v_resp IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.pessoas pe
    WHERE pe.id = v_resp AND pe.empresa_id = v_empresa AND pe.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'responsável não encontrado' USING ERRCODE = '42501';
  END IF;

  IF v_versao IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.documento_versoes x
    JOIN public.documentos d ON d.id = x.documento_id WHERE x.id = v_versao AND d.projeto_id = p_projeto) THEN
    RAISE EXCEPTION 'documento fora do projeto' USING ERRCODE = '42501';
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.apontamentos (empresa_id, projeto_id, numero, titulo, descricao, categoria, prioridade, local,
      evidencia, responsavel_id, prazo, documento_versao_id, criado_por)
    SELECT v_empresa, p_projeto, COALESCE(max(a.numero), 0) + 1, v_titulo, NULLIF(btrim(p_dados->>'descricao'), ''),
      COALESCE(p_dados->>'categoria', 'interferencia'), COALESCE(p_dados->>'prioridade', 'media'),
      NULLIF(btrim(p_dados->>'local'), ''), NULLIF(btrim(p_dados->>'evidencia'), ''), v_resp,
      NULLIF(p_dados->>'prazo', '')::date, v_versao, auth.uid()
    FROM public.apontamentos a WHERE a.projeto_id = p_projeto
    RETURNING id INTO v_id;
    PERFORM public._apontamento_registrar(v_id, v_empresa, 'criou', NULL, NULL);
  ELSE
    SELECT * INTO v_antes FROM public.apontamentos a
    WHERE a.id = p_id AND a.projeto_id = p_projeto AND a.empresa_id = v_empresa FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'apontamento não encontrado' USING ERRCODE = '42501'; END IF;
    IF v_antes.situacao IN ('resolvido', 'cancelado') THEN
      RAISE EXCEPTION 'Reabra o apontamento antes de editar';
    END IF;
    v_id := p_id;
    UPDATE public.apontamentos a SET titulo = v_titulo, descricao = NULLIF(btrim(p_dados->>'descricao'), ''),
      categoria = COALESCE(p_dados->>'categoria', a.categoria), prioridade = COALESCE(p_dados->>'prioridade', a.prioridade),
      local = NULLIF(btrim(p_dados->>'local'), ''), evidencia = NULLIF(btrim(p_dados->>'evidencia'), ''),
      responsavel_id = v_resp, prazo = NULLIF(p_dados->>'prazo', '')::date,
      documento_versao_id = v_versao, atualizado_em = now()
    WHERE a.id = p_id;
    PERFORM public._apontamento_registrar(v_id, v_empresa, 'editou', NULL, NULL);
    DELETE FROM public.apontamento_disciplinas d WHERE d.apontamento_id = v_id AND d.disciplina_id <> ALL (v_disc);
  END IF;

  INSERT INTO public.apontamento_disciplinas (apontamento_id, disciplina_id, empresa_id)
  SELECT v_id, x, v_empresa FROM unnest(v_disc) x ON CONFLICT DO NOTHING;
  -- Disciplina nova num apontamento que esperava validação ainda precisa responder.
  UPDATE public.apontamentos a SET situacao = 'em_correcao'
  WHERE a.id = v_id AND a.situacao = 'aguardando_validacao'
    AND EXISTS (SELECT 1 FROM public.apontamento_disciplinas d WHERE d.apontamento_id = v_id AND d.respondida_em IS NULL);
  IF v_resp IS DISTINCT FROM v_antes.responsavel_id AND v_resp IS NOT NULL THEN
    PERFORM public._apontamento_avisar(v_id, 'atribuido', 'Apontamento para você');
  END IF;
  RETURN v_id;
END;
$$;

-- Muda a situação. Validar, devolver, reabrir e cancelar são da coordenação; devolver, reabrir e cancelar pedem motivo.
CREATE FUNCTION public.apontamento_mover(p_id uuid, p_acao text, p_comentario text DEFAULT NULL, p_disciplina uuid DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v public.apontamentos;
  v_nova text;
  v_detalhe text;
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'sem permissão para mover apontamento' USING ERRCODE = '42501';
  END IF;
  SELECT a.* INTO v FROM public.apontamentos a
  JOIN public.projetos p ON p.id = a.projeto_id AND p.deleted_at IS NULL
  WHERE a.id = p_id AND a.empresa_id = v_empresa FOR UPDATE OF a;
  IF NOT FOUND THEN RAISE EXCEPTION 'apontamento não encontrado' USING ERRCODE = '42501'; END IF;

  v_nova := CASE
    WHEN p_acao = 'comentar' THEN v.situacao
    WHEN p_acao = 'analisar' AND v.situacao IN ('aberto', 'reaberto') THEN 'em_analise'
    WHEN p_acao = 'iniciar' AND v.situacao IN ('aberto', 'em_analise', 'reaberto') THEN 'em_correcao'
    WHEN p_acao = 'responder' AND v.situacao = 'em_correcao' THEN 'aguardando_validacao'
    WHEN p_acao = 'validar' AND v.situacao = 'aguardando_validacao' THEN 'resolvido'
    WHEN p_acao = 'devolver' AND v.situacao = 'aguardando_validacao' THEN 'em_correcao'
    WHEN p_acao = 'reabrir' AND v.situacao IN ('resolvido', 'cancelado') THEN 'reaberto'
    WHEN p_acao = 'cancelar' AND v.situacao NOT IN ('resolvido', 'cancelado') THEN 'cancelado'
  END;
  IF v_nova IS NULL THEN
    RAISE EXCEPTION 'A situação mudou. Atualize e tente de novo.';
  END IF;
  IF p_acao IN ('validar', 'devolver', 'reabrir', 'cancelar') AND NOT public._coordena_projetos() THEN
    RAISE EXCEPTION 'Só a coordenação valida, devolve, reabre ou cancela' USING ERRCODE = '42501';
  END IF;
  IF p_acao IN ('devolver', 'reabrir', 'cancelar', 'comentar') AND btrim(COALESCE(p_comentario, '')) = '' THEN
    RAISE EXCEPTION 'Escreva o motivo no comentário';
  END IF;

  IF p_acao = 'responder' THEN
    UPDATE public.apontamento_disciplinas d SET respondida_em = now()
    WHERE d.apontamento_id = p_id AND d.respondida_em IS NULL AND (p_disciplina IS NULL OR d.disciplina_id = p_disciplina);
    IF NOT FOUND THEN RAISE EXCEPTION 'Esta parte já foi respondida'; END IF;
    SELECT d.nome INTO v_detalhe FROM public.projeto_disciplinas d WHERE d.id = p_disciplina;
    -- Só vai para validação quando todas as disciplinas responderam.
    IF EXISTS (SELECT 1 FROM public.apontamento_disciplinas d WHERE d.apontamento_id = p_id AND d.respondida_em IS NULL) THEN
      v_nova := v.situacao;
    END IF;
  ELSIF p_acao IN ('devolver', 'reabrir') THEN
    UPDATE public.apontamento_disciplinas d SET respondida_em = NULL WHERE d.apontamento_id = p_id;
  END IF;

  UPDATE public.apontamentos a SET situacao = v_nova, atualizado_em = now(),
    resolvido_em = CASE WHEN v_nova = 'resolvido' THEN COALESCE(a.resolvido_em, now()) END
  WHERE a.id = p_id;
  PERFORM public._apontamento_registrar(p_id, v_empresa, p_acao, v_detalhe, p_comentario);

  IF v_nova = 'aguardando_validacao' AND v.situacao <> v_nova THEN
    PERFORM public._apontamento_avisar(p_id, 'validar', 'Apontamento para validar');
  ELSIF p_acao IN ('devolver', 'reabrir') THEN
    PERFORM public._apontamento_avisar(p_id, 'devolvido',
      CASE p_acao WHEN 'devolver' THEN 'Apontamento devolvido' ELSE 'Apontamento reaberto' END);
  END IF;
  RETURN v_nova;
END;
$$;

-- Lembrete dentro da Pilar para quem está com apontamento vencido. Uma pessoa pede; no máximo um por dia e apontamento.
CREATE FUNCTION public.apontamentos_cobrar(p_projeto uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v record;
  v_n integer := 0;
BEGIN
  IF NOT public._coordena_projetos() THEN
    RAISE EXCEPTION 'Só a coordenação cobra apontamento vencido' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.projetos p WHERE p.id = p_projeto AND p.empresa_id = v_empresa AND p.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'projeto não encontrado' USING ERRCODE = '42501';
  END IF;
  FOR v IN
    SELECT a.id FROM public.apontamentos a
    JOIN public.pessoas pe ON pe.id = a.responsavel_id AND pe.deleted_at IS NULL
    JOIN public.profiles pr ON pr.id = pe.profile_id AND pr.empresa_id = v_empresa AND pr.desativado_em IS NULL
    WHERE a.projeto_id = p_projeto AND a.empresa_id = v_empresa AND a.prazo < v_hoje AND pr.id <> auth.uid()
      AND a.situacao IN ('aberto', 'em_analise', 'em_correcao', 'reaberto')
      AND NOT EXISTS (SELECT 1 FROM public.apontamento_eventos e WHERE e.apontamento_id = a.id AND e.acao = 'cobrou'
        AND (e.criado_em AT TIME ZONE 'America/Sao_Paulo')::date = v_hoje)
    ORDER BY a.numero FOR UPDATE OF a
  LOOP
    PERFORM public._apontamento_avisar(v.id, 'vencido', 'Apontamento com prazo vencido');
    PERFORM public._apontamento_registrar(v.id, v_empresa, 'cobrou', NULL, NULL);
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END;
$$;

REVOKE ALL ON FUNCTION public._apontamento_registrar(uuid, uuid, text, text, text),
  public._apontamento_avisar(uuid, text, text), public.apontamento_salvar(uuid, jsonb, uuid),
  public.apontamento_mover(uuid, text, text, uuid), public.apontamentos_cobrar(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apontamento_salvar(uuid, jsonb, uuid),
  public.apontamento_mover(uuid, text, text, uuid), public.apontamentos_cobrar(uuid) TO authenticated;
