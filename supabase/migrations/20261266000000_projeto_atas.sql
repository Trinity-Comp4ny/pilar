-- SPEC 187: ata de projeto. A IA sugere pendências com o trecho que as sustenta; só a coordenação cria apontamento.
CREATE TABLE public.projeto_atas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  projeto_id uuid NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  titulo text NOT NULL CHECK (btrim(titulo) <> '' AND length(titulo) <= 200),
  data date NOT NULL,
  texto text NOT NULL CHECK (btrim(texto) <> '' AND length(texto) <= 30000),
  analisada_em timestamptz,
  criada_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  criada_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX projeto_atas_projeto ON public.projeto_atas (projeto_id, data DESC);
CREATE INDEX projeto_atas_empresa ON public.projeto_atas (empresa_id);
CREATE INDEX projeto_atas_autor ON public.projeto_atas (criada_por);

ALTER TABLE public.apontamentos ADD COLUMN ata_id uuid REFERENCES public.projeto_atas(id) ON DELETE SET NULL;
CREATE INDEX apontamentos_ata ON public.apontamentos (ata_id);

CREATE TABLE public.projeto_ata_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ata_id uuid NOT NULL REFERENCES public.projeto_atas(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  ordem integer NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('pendencia', 'decisao', 'pergunta')),
  titulo text NOT NULL CHECK (length(titulo) <= 200),
  trecho text NOT NULL CHECK (btrim(trecho) <> '' AND length(trecho) <= 600),
  categoria text,
  prioridade text CHECK (prioridade IN ('critica', 'alta', 'media', 'baixa')),
  disciplinas uuid[] NOT NULL DEFAULT '{}',
  responsavel_id uuid REFERENCES public.pessoas(id) ON DELETE SET NULL,
  prazo date,
  parecido_id uuid REFERENCES public.apontamentos(id) ON DELETE SET NULL,
  situacao text NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente', 'criada', 'vinculada', 'rejeitada')),
  apontamento_id uuid REFERENCES public.apontamentos(id) ON DELETE SET NULL,
  decidido_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decidido_em timestamptz
);
-- O mesmo trecho não gera duas sugestões: analisar de novo não repete o que já foi decidido.
CREATE UNIQUE INDEX projeto_ata_itens_trecho ON public.projeto_ata_itens (ata_id, tipo, md5(lower(trecho)));
CREATE INDEX projeto_ata_itens_empresa ON public.projeto_ata_itens (empresa_id);
CREATE INDEX projeto_ata_itens_responsavel ON public.projeto_ata_itens (responsavel_id);
CREATE INDEX projeto_ata_itens_parecido ON public.projeto_ata_itens (parecido_id);
CREATE INDEX projeto_ata_itens_apontamento ON public.projeto_ata_itens (apontamento_id);
CREATE INDEX projeto_ata_itens_decidido_por ON public.projeto_ata_itens (decidido_por);

ALTER TABLE public.projeto_atas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projeto_ata_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY projeto_atas_select ON public.projeto_atas FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('projetos', 'viewer')));
CREATE POLICY projeto_ata_itens_select ON public.projeto_ata_itens FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('projetos', 'viewer')));
REVOKE ALL ON public.projeto_atas, public.projeto_ata_itens FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.projeto_atas, public.projeto_ata_itens TO authenticated;
GRANT ALL ON public.projeto_atas, public.projeto_ata_itens TO service_role;

CREATE FUNCTION public._coordena_projetos()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT NOT seguranca.eh_app_externo() AND public.user_has_feature('projetos', 'editor') AND EXISTS (
    SELECT 1 FROM public.profiles pr
    WHERE pr.id = auth.uid() AND pr.role IN ('admin', 'ultra_admin', 'owner', 'coordenador'));
$$;

CREATE FUNCTION public.ata_salvar(p_projeto uuid, p_titulo text, p_data date, p_texto text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_id uuid;
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') OR NOT EXISTS (
    SELECT 1 FROM public.projetos p WHERE p.id = p_projeto AND p.empresa_id = v_empresa AND p.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'projeto não encontrado ou sem permissão' USING ERRCODE = '42501';
  END IF;
  IF btrim(COALESCE(p_titulo, '')) = '' OR btrim(COALESCE(p_texto, '')) = '' OR p_data IS NULL THEN
    RAISE EXCEPTION 'Informe título, data e o texto da ata';
  END IF;
  IF length(btrim(p_texto)) > 30000 THEN RAISE EXCEPTION 'A ata passa de 30.000 caracteres. Divida em duas.'; END IF;
  INSERT INTO public.projeto_atas (empresa_id, projeto_id, titulo, data, texto, criada_por)
  VALUES (v_empresa, p_projeto, btrim(p_titulo), p_data, btrim(p_texto), auth.uid()) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- Só a função de análise grava sugestão. Confere de novo no banco: trecho dentro da ata, disciplina do projeto, gente da empresa.
CREATE FUNCTION public.ata_itens_gravar(p_ata uuid, p_itens jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v public.projeto_atas;
  v_n integer;
BEGIN
  SELECT * INTO v FROM public.projeto_atas a WHERE a.id = p_ata FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ata não encontrada'; END IF;
  DELETE FROM public.projeto_ata_itens i WHERE i.ata_id = p_ata AND i.situacao = 'pendente';
  INSERT INTO public.projeto_ata_itens (ata_id, empresa_id, ordem, tipo, titulo, trecho, categoria, prioridade,
    disciplinas, responsavel_id, prazo, parecido_id)
  SELECT p_ata, v.empresa_id, x.n, x.i->>'tipo', left(x.i->>'titulo', 200), x.i->>'trecho', x.i->>'categoria', x.i->>'prioridade',
    ARRAY(SELECT d.id FROM public.projeto_disciplinas d WHERE d.projeto_id = v.projeto_id
      AND d.id::text IN (SELECT jsonb_array_elements_text(COALESCE(x.i->'disciplinas', '[]')))),
    (SELECT pe.id FROM public.pessoas pe WHERE pe.id::text = x.i->>'responsavel_id' AND pe.empresa_id = v.empresa_id AND pe.deleted_at IS NULL),
    NULLIF(x.i->>'prazo', '')::date,
    (SELECT ap.id FROM public.apontamentos ap WHERE ap.id::text = x.i->>'parecido_id' AND ap.projeto_id = v.projeto_id)
  FROM jsonb_array_elements(p_itens) WITH ORDINALITY AS x(i, n)
  WHERE position(x.i->>'trecho' IN v.texto) > 0
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  UPDATE public.projeto_atas a SET analisada_em = now() WHERE a.id = p_ata;
  RETURN v_n;
END;
$$;

-- Criar (com os dados revisados), vincular a um apontamento que já existe ou rejeitar. Só a coordenação.
CREATE FUNCTION public.ata_item_decidir(p_id uuid, p_decisao text, p_dados jsonb DEFAULT NULL, p_apontamento uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v public.projeto_ata_itens;
  v_ata public.projeto_atas;
  v_ap uuid;
BEGIN
  IF NOT public._coordena_projetos() THEN
    RAISE EXCEPTION 'Só a coordenação decide sugestão de ata' USING ERRCODE = '42501';
  END IF;
  SELECT i.* INTO v FROM public.projeto_ata_itens i WHERE i.id = p_id AND i.empresa_id = v_empresa AND i.tipo = 'pendencia' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'sugestão não encontrada' USING ERRCODE = '42501'; END IF;
  IF v.situacao <> 'pendente' THEN RAISE EXCEPTION 'Esta sugestão já foi decidida'; END IF;
  SELECT * INTO v_ata FROM public.projeto_atas a WHERE a.id = v.ata_id;

  IF p_decisao = 'criar' THEN
    v_ap := public.apontamento_salvar(v_ata.projeto_id, p_dados);
    UPDATE public.apontamentos a SET ata_id = v_ata.id WHERE a.id = v_ap;
    UPDATE public.apontamento_eventos e SET detalhe = 'ata: ' || v_ata.titulo, comentario = v.trecho
    WHERE e.apontamento_id = v_ap AND e.acao = 'criou';
  ELSIF p_decisao = 'vincular' THEN
    SELECT a.id INTO v_ap FROM public.apontamentos a WHERE a.id = p_apontamento AND a.projeto_id = v_ata.projeto_id;
    IF v_ap IS NULL THEN RAISE EXCEPTION 'apontamento não encontrado' USING ERRCODE = '42501'; END IF;
    PERFORM public._apontamento_registrar(v_ap, v_empresa, 'vinculou', 'ata: ' || v_ata.titulo, v.trecho);
  ELSIF p_decisao <> 'rejeitar' THEN
    RAISE EXCEPTION 'decisão desconhecida' USING ERRCODE = '22023';
  END IF;
  UPDATE public.projeto_ata_itens i SET apontamento_id = v_ap, decidido_por = auth.uid(), decidido_em = now(),
    situacao = CASE p_decisao WHEN 'criar' THEN 'criada' WHEN 'vincular' THEN 'vinculada' ELSE 'rejeitada' END
  WHERE i.id = p_id;
  RETURN v_ap;
END;
$$;

-- Apaga a ata e as sugestões. O apontamento criado continua, com o trecho no histórico.
CREATE FUNCTION public.ata_excluir(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public._coordena_projetos() THEN
    RAISE EXCEPTION 'Só a coordenação apaga ata' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.projeto_atas a WHERE a.id = p_id AND a.empresa_id = public.get_user_empresa_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'ata não encontrada' USING ERRCODE = '42501'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public._coordena_projetos(), public.ata_salvar(uuid, text, date, text),
  public.ata_itens_gravar(uuid, jsonb), public.ata_item_decidir(uuid, text, jsonb, uuid), public.ata_excluir(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ata_salvar(uuid, text, date, text),
  public.ata_item_decidir(uuid, text, jsonb, uuid), public.ata_excluir(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ata_itens_gravar(uuid, jsonb) TO service_role;
