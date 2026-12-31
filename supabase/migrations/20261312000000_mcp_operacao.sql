-- MCP: converter lead ou proposta e convidar para o portal. O app de IA só prepara o pedido;
-- quem aplica é a pessoa, na Pilar. Não há confirmação pela conversa nem desfazer.

CREATE FUNCTION public.mcp_operacao_registrar(p_empresa uuid,p_usuario uuid,p_chave text,p_input jsonb,p_result jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_run public.agent_runs%ROWTYPE;
BEGIN
  INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
  VALUES(p_empresa,p_usuario,'mcp_operacao','pending_review',p_result->>'operacao',p_chave,p_input,p_result)
  ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING * INTO v_run;
  IF NOT FOUND THEN
    SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=p_empresa AND created_by=p_usuario
      AND agent_type='mcp_operacao' AND idempotency_key=p_chave;
  END IF;
  IF v_run.id IS NULL OR v_run.input->'pedido' IS DISTINCT FROM p_input->'pedido'
  THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status,'mudanca',v_run.result);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_operacao_registrar(uuid,uuid,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_operacao_registrar(uuid,uuid,text,jsonb,jsonb) TO service_role;

CREATE FUNCTION public.mcp_operacao_preparar(p_operacao text,p_id uuid,p_email text,p_quem jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_empresa uuid:=(p_quem->>'empresa_id')::uuid;
  v_usuario uuid:=(p_quem->>'usuario_id')::uuid;
  v_client uuid:=(p_quem->>'client_id')::uuid;
  v_chave uuid:=(p_quem->>'chave_requisicao')::uuid;
  v_email text:=lower(btrim(p_email));
  v_dominio text:=CASE p_operacao WHEN 'converter_proposta' THEN 'novos_projetos' ELSE 'clientes' END;
  v_tabela text:=CASE p_operacao WHEN 'converter_lead' THEN 'leads' WHEN 'converter_proposta' THEN 'propostas'
    WHEN 'convidar_portal' THEN 'clientes' END;
  v_destino text:=CASE p_operacao WHEN 'converter_lead' THEN 'cliente_id' WHEN 'converter_proposta' THEN 'projeto_id' END;
  v_exigido jsonb;
  v_linha jsonb;
BEGIN
  IF v_tabela IS NULL OR p_id IS NULL OR v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL
    OR v_chave IS NULL OR p_session_id IS NULL
    OR (p_operacao='convidar_portal') <> (v_email IS NOT NULL)
    OR (v_email IS NOT NULL AND (length(v_email)>200 OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  v_exigido:=public.mcp_acao_abrir(v_empresa,v_usuario,v_client,p_session_id,v_dominio);
  v_linha:=public.mcp_acao_ler(v_tabela,p_id,ARRAY[COALESCE(v_destino,'id')],v_empresa);
  IF v_linha IS NULL OR (v_destino IS NOT NULL AND v_linha->>v_destino IS NOT NULL)
  THEN RAISE EXCEPTION 'Registro indisponível' USING ERRCODE='22023'; END IF;

  RETURN public.mcp_operacao_registrar(v_empresa,v_usuario,
    'mcp-operacao:'||v_usuario::text||':'||v_client::text||':'||v_chave::text,
    jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
      'grant_habilitado_em',v_exigido->>'habilitado_em',
      'pedido',jsonb_build_object('operacao',p_operacao,'id',p_id,'email',v_email)),
    jsonb_strip_nulls(jsonb_build_object('operacao',p_operacao,'dominio',v_dominio,'registro_id',p_id,
      'titulo',v_linha->>'rotulo','email',v_email)));
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_operacao_preparar(text,uuid,text,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_operacao_preparar(text,uuid,text,jsonb,uuid) TO service_role;

-- A decisão da pessoa. O convite é enviado pela função da tela antes desta chamada: aqui só se registra.
CREATE FUNCTION public.mcp_operacao_revisar(p_run_id uuid,p_aprovar boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid:=auth.uid();
  v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE;
  v_operacao text;
  v_registro uuid;
  v_criado uuid;
  v_status public.agent_run_status;
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL OR p_run_id IS NULL OR p_aprovar IS NULL
    OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL)
  THEN RAISE EXCEPTION 'Sessão humana necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_operacao' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  v_status:=CASE WHEN p_aprovar THEN 'executed' ELSE 'rejected' END;
  IF v_run.status=v_status THEN RETURN jsonb_build_object('status',v_status); END IF;
  IF v_run.status<>'pending_review' THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  v_operacao:=v_run.result->>'operacao';
  v_registro:=(v_run.result->>'registro_id')::uuid;

  IF p_aprovar AND v_operacao IN ('converter_lead','converter_proposta') THEN
    -- Pedido de app desconectado ou sem permissão não vale mais.
    IF NOT public.mcp_acao_permissao((v_run.input->>'client_id')::uuid,v_run.result->>'dominio')
      OR NOT EXISTS(SELECT 1 FROM seguranca.mcp_acao_grants g WHERE g.empresa_id=v_empresa AND g.usuario_id=v_usuario
        AND g.client_id=(v_run.input->>'client_id')::uuid AND g.dominio=v_run.result->>'dominio'
        AND g.habilitado_em=(v_run.input->>'grant_habilitado_em')::timestamptz AND g.revogado_em IS NULL)
    THEN RAISE EXCEPTION 'Permissão do aplicativo não está ativa' USING ERRCODE='42501'; END IF;
    IF v_operacao='converter_lead' THEN
      PERFORM 1 FROM public.leads WHERE id=v_registro AND empresa_id=v_empresa AND deleted_at IS NULL FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Lead indisponível' USING ERRCODE='22023'; END IF;
      v_criado:=public.rpc_converter_lead_cliente(v_registro);
    ELSE
      PERFORM 1 FROM public.propostas WHERE id=v_registro AND empresa_id=v_empresa AND deleted_at IS NULL FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Proposta indisponível' USING ERRCODE='22023'; END IF;
      v_criado:=public.rpc_converter_proposta_projeto(v_registro);
    END IF;
  END IF;

  UPDATE public.agent_runs SET status=v_status,entity_id=v_criado,reviewed_by=v_usuario,reviewed_at=now()
    WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_operacao_revisao',v_run.result,jsonb_build_object('status',v_status,'criado_id',v_criado));
  RETURN jsonb_build_object('status',v_status,'criado_id',v_criado);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_operacao_revisar(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_operacao_revisar(uuid,boolean) TO authenticated;

-- Só o servidor cria este tipo; a pessoa lê o próprio pedido e nenhum app externo o enxerga.
CREATE POLICY mcp_operacao_runs_select ON public.agent_runs AS RESTRICTIVE FOR SELECT TO authenticated
  USING(agent_type<>'mcp_operacao' OR (created_by=(SELECT auth.uid()) AND NOT (SELECT seguranca.eh_app_externo())));
CREATE POLICY mcp_operacao_runs_insert ON public.agent_runs AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK(agent_type<>'mcp_operacao');
CREATE POLICY mcp_operacao_runs_update ON public.agent_runs AS RESTRICTIVE FOR UPDATE TO authenticated
  USING(agent_type<>'mcp_operacao') WITH CHECK(agent_type<>'mcp_operacao');
CREATE POLICY mcp_operacao_runs_delete ON public.agent_runs AS RESTRICTIVE FOR DELETE TO authenticated
  USING(agent_type<>'mcp_operacao');
CREATE POLICY mcp_operacao_actions_insert ON public.agent_actions AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK(NOT EXISTS(SELECT 1 FROM public.agent_runs r WHERE r.id=run_id AND r.agent_type='mcp_operacao'));
