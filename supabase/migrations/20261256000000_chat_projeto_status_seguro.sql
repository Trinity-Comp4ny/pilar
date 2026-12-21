-- Renumbered after existing staging migration 20261255000000.
-- Preserve original SQL and human approval/tenant rules; avoid duplicate version IDs.
-- A mesma fila e a mesma transação de revisão para chat interno e MCP.
-- O chat não usa credencial externa; continua limitado à sessão humana do gestor.
CREATE FUNCTION public.mcp_projetos_preparar_chat(p_projeto_id uuid,p_status_destino text,p_chave uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid := auth.uid();
  v_empresa uuid := public.get_user_empresa_id();
  v_p public.projetos%ROWTYPE;
  v_run public.agent_runs%ROWTYPE;
  v_key text;
BEGIN
  IF v_usuario IS NULL OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL)
    OR NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false)
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  IF p_projeto_id IS NULL OR p_chave IS NULL OR p_status_destino IS NULL
    OR p_status_destino NOT IN ('Planejamento','Em andamento','Execução','Revisão')
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=v_usuario AND p.empresa_id=v_empresa AND p.desativado_em IS NULL AND p.role IN ('admin','owner','ultra_admin')
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL FOR SHARE OF p,e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions WHERE empresa_id=v_empresa FOR SHARE;
  IF NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false)
  THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  v_key := 'chat-projeto-status:'||v_usuario::text||':'||p_chave::text;
  SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
     AND agent_type='mcp_projeto_status' AND idempotency_key=v_key;
  IF NOT FOUND THEN
    SELECT * INTO v_p FROM public.projetos WHERE id=p_projeto_id AND empresa_id=v_empresa AND deleted_at IS NULL FOR SHARE;
    IF NOT FOUND OR v_p.status IS NULL OR v_p.status::text NOT IN ('Planejamento','Em andamento','Execução','Revisão')
      OR v_p.status::text=p_status_destino THEN RAISE EXCEPTION 'Transição indisponível' USING ERRCODE='22023'; END IF;
    INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
    VALUES(v_empresa,v_usuario,'mcp_projeto_status','pending_review','projeto',v_key,
      jsonb_build_object('origem','chat'),
      jsonb_build_object('projeto_id',v_p.id,'status_anterior',v_p.status,'status_destino',p_status_destino,'updated_at',v_p.updated_at,'etapa_id',v_p.etapa_id))
    ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING * INTO v_run;
    IF NOT FOUND THEN
      SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario AND agent_type='mcp_projeto_status' AND idempotency_key=v_key;
    END IF;
  END IF;
  IF v_run.id IS NULL OR v_run.input->>'origem' IS DISTINCT FROM 'chat'
    OR v_run.result->>'projeto_id' IS DISTINCT FROM p_projeto_id::text OR v_run.result->>'status_destino' IS DISTINCT FROM p_status_destino
  THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_projetos_preparar_chat(uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_projetos_preparar_chat(uuid,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mcp_projetos_revisar(p_run_id uuid,p_aprovar boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid := auth.uid();
  v_empresa uuid := public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE;
  v_p public.projetos%ROWTYPE;
  v_client uuid;
  v_grant seguranca.mcp_projetos_grants%ROWTYPE;
  v_destino text;
BEGIN
  IF v_usuario IS NULL OR p_run_id IS NULL OR p_aprovar IS NULL OR seguranca.eh_app_externo()
    OR NOT seguranca.mcp_sessao_ativa(NULL) OR NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false)
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa AND created_by=v_usuario AND agent_type='mcp_projeto_status' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF p_aprovar AND v_run.status='executed' THEN RETURN jsonb_build_object('status','executed','entity_id',v_run.entity_id); END IF;
  IF NOT p_aprovar AND v_run.status='rejected' THEN RETURN jsonb_build_object('status','rejected'); END IF;
  IF v_run.status<>'pending_review' THEN RAISE EXCEPTION 'Solicitação encerrada'; END IF;
  IF NOT p_aprovar THEN
    UPDATE public.agent_runs SET status='rejected',reviewed_by=v_usuario,reviewed_at=now() WHERE id=v_run.id;
    INSERT INTO public.agent_actions(run_id,tool_name,args,result) VALUES(v_run.id,'mcp_projetos_revisar','{}',jsonb_build_object('status','rejected'));
    RETURN jsonb_build_object('status','rejected');
  END IF;
  IF v_run.input->>'origem' = 'mcp' THEN
  v_client := (v_run.input->>'client_id')::uuid;
  IF NOT public.mcp_projetos_permissao(v_client)
  THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.oauth_consents c JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=v_usuario AND c.client_id=v_client AND c.id::text=v_run.input->>'consent_id' AND c.revoked_at IS NULL FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_projetos_grants WHERE empresa_id=v_empresa AND usuario_id=v_usuario AND client_id=v_client
      AND consent_id::text=v_run.input->>'consent_id' AND habilitado_em=(v_run.input->>'grant_habilitado_em')::timestamptz AND revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.sessions s WHERE s.id::text=v_run.input->>'session_id' AND s.user_id=v_usuario AND s.oauth_client_id=v_client
      AND s.created_at BETWEEN v_grant.consent_granted_at AND v_grant.habilitado_em AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão indisponível' USING ERRCODE='42501'; END IF;
  ELSIF v_run.input->>'origem' IS DISTINCT FROM 'chat' THEN
    RAISE EXCEPTION 'Origem indisponível' USING ERRCODE='42501';
  END IF;
  -- Lock de perfil, empresa e assinatura: revalidação após concorrência com revogação.
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=v_usuario AND p.empresa_id=v_empresa AND p.desativado_em IS NULL AND p.role IN ('admin','owner','ultra_admin')
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL FOR SHARE OF p,e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions WHERE empresa_id=v_empresa FOR SHARE;
  IF NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false) OR (v_run.input->>'origem' = 'mcp' AND NOT public.mcp_projetos_permissao(v_client))
  THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  v_destino := v_run.result->>'status_destino';
  SELECT * INTO v_p FROM public.projetos WHERE id=(v_run.result->>'projeto_id')::uuid AND empresa_id=v_empresa AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR v_p.status::text IS DISTINCT FROM v_run.result->>'status_anterior'
     OR v_p.updated_at IS DISTINCT FROM (v_run.result->>'updated_at')::timestamptz
     OR v_p.etapa_id IS DISTINCT FROM (v_run.result->>'etapa_id')::uuid
     OR v_destino IS NULL OR v_destino NOT IN ('Planejamento','Em andamento','Execução','Revisão')
     OR v_p.status::text = v_destino OR v_p.status IS NULL OR v_p.status::text NOT IN ('Planejamento','Em andamento','Execução','Revisão')
  THEN RAISE EXCEPTION 'Projeto alterado; prepare novo pedido' USING ERRCODE='40001'; END IF;
  UPDATE public.projetos SET status=v_destino::public.status_projeto WHERE id=v_p.id AND empresa_id=v_empresa RETURNING * INTO v_p;
  IF v_p.status::text IS DISTINCT FROM v_destino THEN RAISE EXCEPTION 'Transição não aplicada'; END IF;
  UPDATE public.agent_runs SET status='executed',entity_id=v_p.id,reviewed_by=v_usuario,reviewed_at=now() WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result) VALUES(v_run.id,'mcp_projetos_revisar',v_run.result,jsonb_build_object('status','executed','projeto_id',v_p.id));
  RETURN jsonb_build_object('status','executed','entity_id',v_p.id);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_projetos_revisar(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_projetos_revisar(uuid,boolean) TO authenticated;
