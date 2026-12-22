-- Contrato x execução: revisões incluídas por disciplina e causa de cada revisão (SPEC 183).
ALTER TABLE public.projeto_disciplinas
  ADD COLUMN revisoes_incluidas smallint CHECK (revisoes_incluidas BETWEEN 0 AND 99);
COMMENT ON COLUMN public.projeto_disciplinas.revisoes_incluidas IS
  'Revisões previstas no contrato. Nulo = não informado, e aí nada é tratado como extraescopo.';

ALTER TABLE public.projeto_disciplina_revisoes
  ADD COLUMN causa text CHECK (causa IN ('cliente', 'interno', 'terceiro'));
COMMENT ON COLUMN public.projeto_disciplina_revisoes.causa IS
  'Quem causou, na decisão de uma pessoa. Nulo = ainda não classificada.';

DROP FUNCTION public.rpc_registrar_revisao(uuid, text, date);
CREATE FUNCTION public.rpc_registrar_revisao(
  p_disciplina_id uuid, p_motivo text, p_solicitada_em date DEFAULT CURRENT_DATE, p_causa text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_empresa_id uuid;
  v_revisao_id uuid;
BEGIN
  SELECT p.empresa_id INTO v_empresa_id
  FROM public.projeto_disciplinas pd
  JOIN public.projetos p ON p.id = pd.projeto_id
  WHERE pd.id = p_disciplina_id;

  IF v_empresa_id IS NULL OR v_empresa_id <> public.get_user_empresa_id() THEN
    RAISE EXCEPTION 'Disciplina não encontrada ou sem permissão';
  END IF;

  IF p_motivo IS NULL OR btrim(p_motivo) = '' THEN
    RAISE EXCEPTION 'Motivo da revisão é obrigatório';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.projeto_disciplina_revisoes
    WHERE projeto_disciplina_id = p_disciplina_id AND concluida_em IS NULL
  ) THEN
    RAISE EXCEPTION 'Já existe uma revisão em aberto nessa disciplina';
  END IF;

  INSERT INTO public.projeto_disciplina_revisoes (projeto_disciplina_id, motivo, solicitada_em, causa, registrada_por)
  VALUES (
    p_disciplina_id, btrim(p_motivo), COALESCE(p_solicitada_em, current_date), p_causa,
    (SELECT ps.id FROM public.pessoas ps WHERE ps.profile_id = auth.uid() AND ps.deleted_at IS NULL LIMIT 1)
  )
  RETURNING id INTO v_revisao_id;

  RETURN v_revisao_id;
END;
$$;
REVOKE ALL ON FUNCTION public.rpc_registrar_revisao(uuid, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_registrar_revisao(uuid, text, date, text) TO authenticated;

CREATE FUNCTION public.rpc_definir_causa_revisao(p_revisao_id uuid, p_causa text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'sem permissão para classificar a revisão' USING ERRCODE = '42501';
  END IF;
  UPDATE public.projeto_disciplina_revisoes r SET causa = p_causa
  FROM public.projeto_disciplinas d JOIN public.projetos p ON p.id = d.projeto_id
  WHERE r.id = p_revisao_id AND d.id = r.projeto_disciplina_id AND p.deleted_at IS NULL
    AND p.empresa_id = public.get_user_empresa_id();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'revisão não encontrada ou sem permissão' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.rpc_definir_causa_revisao(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_definir_causa_revisao(uuid, text) TO authenticated;
