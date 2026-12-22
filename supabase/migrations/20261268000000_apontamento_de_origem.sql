-- SPEC 192: pedido do cliente no portal e registro da obra viram apontamento do projeto, com a origem ligada.
-- Não copia a mensagem para o histórico: quem não vê o portal também não a lê por aqui.
ALTER TABLE public.apontamentos
  ADD COLUMN mensagem_id uuid REFERENCES public.portal_mensagens (id) ON DELETE SET NULL,
  ADD COLUMN registro_id uuid REFERENCES public.obra_registro (id) ON DELETE SET NULL;
CREATE UNIQUE INDEX apontamentos_mensagem ON public.apontamentos (mensagem_id) WHERE mensagem_id IS NOT NULL;
CREATE UNIQUE INDEX apontamentos_registro ON public.apontamentos (registro_id) WHERE registro_id IS NOT NULL;

CREATE FUNCTION public.apontamento_de_origem(p_projeto uuid, p_dados jsonb, p_mensagem uuid DEFAULT NULL, p_registro uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_numero integer;
  v_id uuid;
BEGIN
  IF num_nonnulls(p_mensagem, p_registro) <> 1 THEN
    RAISE EXCEPTION 'informe uma origem' USING ERRCODE = '22023';
  END IF;

  IF p_mensagem IS NOT NULL THEN
    IF NOT public.user_has_feature('portal_cliente', 'editor') OR NOT EXISTS (
      SELECT 1 FROM public.portal_mensagens m LEFT JOIN public.obras o ON o.id = m.obra_id
      WHERE m.id = p_mensagem AND m.empresa_id = v_empresa AND m.autor_tipo = 'cliente'
        AND p_projeto IN (m.projeto_id, o.projeto_id)
    ) THEN
      RAISE EXCEPTION 'mensagem não encontrada' USING ERRCODE = '42501';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1 FROM public.obra_registro r JOIN public.obras o ON o.id = r.obra_id
    WHERE r.id = p_registro AND r.empresa_id = v_empresa AND o.projeto_id = p_projeto
  ) THEN
    RAISE EXCEPTION 'registro não encontrado' USING ERRCODE = '42501';
  END IF;

  -- apontamento_salvar confere a permissão no projeto e trava a linha dele: daqui em diante só um passa por vez.
  v_id := public.apontamento_salvar(p_projeto, p_dados);
  SELECT a.numero INTO v_numero FROM public.apontamentos a
  WHERE a.mensagem_id = p_mensagem OR a.registro_id = p_registro;
  IF FOUND THEN
    RAISE EXCEPTION 'Já existe um apontamento para isto: AP-%', lpad(v_numero::text, 3, '0');
  END IF;
  UPDATE public.apontamentos a SET mensagem_id = p_mensagem, registro_id = p_registro WHERE a.id = v_id;
  UPDATE public.apontamento_eventos e
  SET detalhe = CASE WHEN p_mensagem IS NOT NULL THEN 'pedido do cliente no portal' ELSE 'registro da obra' END
  WHERE e.apontamento_id = v_id AND e.acao = 'criou';
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.apontamento_de_origem(uuid, jsonb, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apontamento_de_origem(uuid, jsonb, uuid, uuid) TO authenticated;
