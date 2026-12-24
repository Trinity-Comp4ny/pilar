-- MCP: até 5 mudanças são confirmadas na própria conversa; mais que isso pede a Pilar.

-- Pedidos no formato antigo (uma tarefa só) não podem mais ser lidos: encerra os que esperavam.
UPDATE public.agent_runs SET status='rejected',reviewed_at=now()
  WHERE agent_type='mcp_tarefa_status' AND status='pending_review' AND NOT COALESCE(result ? 'itens',false);

-- Quantas mudanças este usuário já confirmou pela conversa nos últimos 5 minutos. Conta itens, não
-- pedidos: dividir um lote grande em pedidos pequenos não contorna o limite.
CREATE FUNCTION seguranca.mcp_conversa_usadas(p_usuario uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT COALESCE(sum(CASE WHEN jsonb_typeof(r.result->'itens')='array'
      THEN jsonb_array_length(r.result->'itens') ELSE 1 END),0)::integer
  FROM public.agent_runs r
  WHERE r.created_by=p_usuario AND r.status='executed' AND r.result->>'via'='conversa'
    AND r.agent_type IN ('mcp_tarefa_status','mcp_projeto_status')
    AND r.reviewed_at > now() - interval '5 minutes';
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_conversa_usadas(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.mcp_tarefas_preparar(p_rascunho jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid := (p_rascunho->>'empresa_id')::uuid;
  v_usuario uuid := (p_rascunho->>'usuario_id')::uuid;
  v_client uuid := (p_rascunho->>'client_id')::uuid;
  v_ids uuid[];
  v_itens jsonb;
  v_chave uuid := (p_rascunho->>'chave_requisicao')::uuid;
  v_destino text := p_rascunho->>'status_destino';
  v_consent auth.oauth_consents%ROWTYPE;
  v_grant seguranca.mcp_tarefas_grants%ROWTYPE;
  v_t public.tarefas%ROWTYPE;
  v_run public.agent_runs%ROWTYPE;
  v_key text;
BEGIN
  IF jsonb_typeof(p_rascunho->'tarefa_ids')='array' THEN
    SELECT array_agg(DISTINCT x::uuid ORDER BY x::uuid) INTO v_ids
      FROM jsonb_array_elements_text(p_rascunho->'tarefa_ids') x;
  END IF;
  IF v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_ids IS NULL OR cardinality(v_ids)>50 OR v_chave IS NULL OR p_session_id IS NULL
    OR v_destino IS NULL OR v_destino NOT IN ('a_fazer','fazendo','concluida')
    OR p_rascunho IS NULL OR jsonb_typeof(p_rascunho)<>'object'
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_rascunho) k WHERE k NOT IN
       ('empresa_id','usuario_id','client_id','tarefa_ids','chave_requisicao','status_destino'))
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  SELECT c.* INTO v_consent FROM auth.oauth_consents c JOIN auth.oauth_clients a
    ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=v_usuario AND c.client_id=v_client AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consentimento indisponível' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_tarefas_grants g
    WHERE g.empresa_id=v_empresa AND g.usuario_id=v_usuario AND g.client_id=v_client
      AND g.consent_id=v_consent.id AND g.consent_granted_at=v_consent.granted_at AND g.revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão de tarefas indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM seguranca.mcp_projetos_grants g WHERE g.empresa_id=v_empresa
    AND g.usuario_id=v_usuario AND g.client_id=v_client AND g.consent_id=v_consent.id
    AND g.consent_granted_at=v_consent.granted_at AND g.revogado_em IS NULL
    AND g.habilitado_em=v_grant.projeto_habilitado_em FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão de projetos indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.sessions s WHERE s.id=p_session_id AND s.user_id=v_usuario
    AND s.oauth_client_id=v_client AND s.created_at BETWEEN v_consent.granted_at AND v_grant.habilitado_em
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão OAuth indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=v_usuario AND p.empresa_id=v_empresa AND p.desativado_em IS NULL
      AND p.role IN ('admin','owner','ultra_admin') AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
      AND ('projetos'=ANY(public._universal_features()) OR e.features->'projetos'='true'::jsonb OR p.role='ultra_admin')
    FOR SHARE OF p,e;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=v_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Permissão da gestão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions WHERE empresa_id=v_empresa FOR SHARE;
  IF public.empresa_assinatura_suspensa(v_empresa) THEN RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE='42501'; END IF;
  v_key:='mcp-tarefa-status:'||v_usuario::text||':'||v_client::text||':'||v_chave::text;
  SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
    AND agent_type='mcp_tarefa_status' AND idempotency_key=v_key;
  IF NOT FOUND THEN
    PERFORM 1 FROM public.tarefas t JOIN public.projetos p ON p.id=t.projeto_id
      WHERE t.id=ANY(v_ids) AND t.empresa_id=v_empresa AND p.empresa_id=v_empresa FOR SHARE OF t,p;
    SELECT jsonb_agg(jsonb_build_object('tarefa_id',t.id,'projeto_id',t.projeto_id,'titulo',t.titulo,
        'status_anterior',t.status,'updated_at',t.updated_at) ORDER BY t.id)
      INTO v_itens
      FROM public.tarefas t JOIN public.projetos p ON p.id=t.projeto_id
      WHERE t.id=ANY(v_ids) AND t.empresa_id=v_empresa AND p.empresa_id=v_empresa AND p.deleted_at IS NULL
        AND p.status IN ('Planejamento','Em andamento','Execução','Revisão')
        AND t.status IN ('a_fazer','fazendo','concluida') AND t.status<>v_destino;
    IF v_itens IS NULL OR jsonb_array_length(v_itens)<>cardinality(v_ids)
    THEN RAISE EXCEPTION 'Transição de tarefa indisponível' USING ERRCODE='22023'; END IF;
    INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
    VALUES(v_empresa,v_usuario,'mcp_tarefa_status','pending_review','tarefa',v_key,
      jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
        'consent_id',v_consent.id,'grant_habilitado_em',v_grant.habilitado_em),
      jsonb_build_object('status_destino',v_destino,'itens',v_itens))
    ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING * INTO v_run;
    IF NOT FOUND THEN
      SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
        AND agent_type='mcp_tarefa_status' AND idempotency_key=v_key;
    END IF;
  END IF;
  IF v_run.id IS NULL OR v_run.input->>'consent_id' IS DISTINCT FROM v_consent.id::text
    OR (v_run.input->>'grant_habilitado_em')::timestamptz IS DISTINCT FROM v_grant.habilitado_em
    OR v_run.result->>'status_destino' IS DISTINCT FROM v_destino
    OR (SELECT array_agg((i->>'tarefa_id')::uuid ORDER BY (i->>'tarefa_id')::uuid)
          FROM jsonb_array_elements(v_run.result->'itens') i) IS DISTINCT FROM v_ids
  THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status,
    'status_destino',v_destino,'itens',v_run.result->'itens',
    'pode_confirmar_na_conversa',
      jsonb_array_length(v_run.result->'itens') + seguranca.mcp_conversa_usadas(v_usuario) <= 5);
END;
$$;

-- Aplica um pedido já travado. Quem chama (revisão na Pilar ou confirmação na conversa) valida
-- antes quem está pedindo; aqui valem a permissão do app e o estado atual de cada tarefa.
CREATE FUNCTION seguranca.mcp_tarefas_aplicar(p_run_id uuid,p_excluir uuid[],p_via text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid:=auth.uid(); v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE; v_grant seguranca.mcp_tarefas_grants%ROWTYPE;
  v_t public.tarefas%ROWTYPE; v_client uuid; v_destino text; v_item jsonb;
  v_aplicar jsonb;
BEGIN
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_tarefa_status' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  v_client:=(v_run.input->>'client_id')::uuid;
  IF v_run.input->>'origem' IS DISTINCT FROM 'mcp' OR NOT public.mcp_tarefas_permissao(v_client)
  THEN RAISE EXCEPTION 'Consentimento indisponível' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_tarefas_grants g
    WHERE g.empresa_id=v_empresa AND g.usuario_id=v_usuario AND g.client_id=v_client
      AND g.consent_id::text=v_run.input->>'consent_id'
      AND g.habilitado_em=(v_run.input->>'grant_habilitado_em')::timestamptz AND g.revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão revogada' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.oauth_consents c JOIN auth.oauth_clients a ON a.id=c.client_id
    WHERE c.id=v_grant.consent_id AND c.user_id=v_usuario AND c.client_id=v_client
      AND c.granted_at=v_grant.consent_granted_at AND c.revoked_at IS NULL AND a.deleted_at IS NULL FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consentimento revogado' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.sessions s WHERE s.id::text=v_run.input->>'session_id'
    AND s.user_id=v_usuario AND s.oauth_client_id=v_client
    AND s.created_at BETWEEN v_grant.consent_granted_at AND v_grant.habilitado_em
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão expirada' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=v_usuario AND p.empresa_id=v_empresa AND p.desativado_em IS NULL
      AND p.role IN ('admin','owner','ultra_admin') AND e.deleted_at IS NULL AND e.leitura_desde IS NULL FOR SHARE OF p,e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Perfil indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions WHERE empresa_id=v_empresa FOR SHARE;
  IF NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false) OR NOT public.mcp_tarefas_permissao(v_client)
  THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  v_destino:=v_run.result->>'status_destino';
  SELECT jsonb_agg(i) INTO v_aplicar FROM jsonb_array_elements(v_run.result->'itens') i
    WHERE NOT ((i->>'tarefa_id')::uuid = ANY(COALESCE(p_excluir,'{}')));
  IF v_aplicar IS NULL THEN RAISE EXCEPTION 'Marque ao menos uma tarefa' USING ERRCODE='22023'; END IF;
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_aplicar) LOOP
    SELECT t.* INTO v_t FROM public.tarefas t JOIN public.projetos p ON p.id=t.projeto_id
      WHERE t.id=(v_item->>'tarefa_id')::uuid AND t.empresa_id=v_empresa
        AND p.empresa_id=v_empresa AND p.id=(v_item->>'projeto_id')::uuid AND p.deleted_at IS NULL
        AND p.status IN ('Planejamento','Em andamento','Execução','Revisão') FOR UPDATE OF t,p;
    IF NOT FOUND OR v_t.status IS DISTINCT FROM v_item->>'status_anterior'
      OR v_t.updated_at IS DISTINCT FROM (v_item->>'updated_at')::timestamptz
      OR v_destino NOT IN ('a_fazer','fazendo','concluida')
    THEN RAISE EXCEPTION 'Tarefa mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;
    UPDATE public.tarefas SET status=v_destino WHERE id=v_t.id AND empresa_id=v_empresa RETURNING * INTO v_t;
    IF v_t.status IS DISTINCT FROM v_destino THEN RAISE EXCEPTION 'Status não aplicado'; END IF;
  END LOOP;
  UPDATE public.agent_runs SET status='executed',reviewed_by=v_usuario,reviewed_at=now(),
      result=v_run.result || jsonb_build_object('itens',v_aplicar,'via',p_via)
    WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_tarefas_revisar',v_run.result,
      jsonb_build_object('status','executed','via',p_via,'quantidade',jsonb_array_length(v_aplicar)));
  RETURN jsonb_build_object('status','executed','quantidade',jsonb_array_length(v_aplicar));
END;
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_tarefas_aplicar(uuid,uuid[],text) FROM PUBLIC,anon,authenticated,service_role;

-- O parâmetro novo tem padrão: manter a assinatura antiga deixaria a chamada ambígua.
DROP FUNCTION public.mcp_tarefas_revisar(uuid,boolean);

-- The authenticated Pilar session approves/rejects; OAuth tokens can never invoke.
CREATE FUNCTION public.mcp_tarefas_revisar(p_run_id uuid,p_aprovar boolean,p_excluir uuid[] DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid:=auth.uid(); v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE;
BEGIN
  IF v_usuario IS NULL OR p_run_id IS NULL OR p_aprovar IS NULL OR seguranca.eh_app_externo()
    OR NOT seguranca.mcp_sessao_ativa(NULL)
    OR NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false)
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_tarefa_status' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF p_aprovar AND v_run.status='executed' THEN RETURN jsonb_build_object('status','executed'); END IF;
  IF NOT p_aprovar AND v_run.status='rejected' THEN RETURN jsonb_build_object('status','rejected'); END IF;
  IF v_run.status<>'pending_review' THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  IF NOT p_aprovar THEN
    UPDATE public.agent_runs SET status='rejected',reviewed_by=v_usuario,reviewed_at=now() WHERE id=v_run.id;
    INSERT INTO public.agent_actions(run_id,tool_name,args,result)
      VALUES(v_run.id,'mcp_tarefas_revisar','{}',jsonb_build_object('status','rejected'));
    RETURN jsonb_build_object('status','rejected');
  END IF;
  RETURN seguranca.mcp_tarefas_aplicar(p_run_id,p_excluir,'pilar');
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefas_revisar(uuid,boolean,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefas_revisar(uuid,boolean,uuid[]) TO authenticated;

-- Confirmação dada dentro da conversa: só o servidor MCP chama, só para o mesmo app e sessão que
-- prepararam, só pedido recente e até 5 mudanças a cada 5 minutos.
CREATE FUNCTION public.mcp_tarefas_confirmar(p_run_id uuid,p_usuario uuid,p_client_id uuid,p_session_id uuid,p_aprovar boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_run public.agent_runs%ROWTYPE;
BEGIN
  IF p_run_id IS NULL OR p_usuario IS NULL OR p_client_id IS NULL OR p_session_id IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('mcp-conversa:'||p_usuario::text,0));
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND created_by=p_usuario
    AND agent_type='mcp_tarefa_status' AND input->>'client_id'=p_client_id::text
    AND input->>'session_id'=p_session_id::text FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF v_run.status='executed' THEN RETURN jsonb_build_object('status','executed'); END IF;
  IF NOT COALESCE(p_aprovar,false) THEN
    IF v_run.status='pending_review' THEN
      UPDATE public.agent_runs SET status='rejected',reviewed_by=p_usuario,reviewed_at=now() WHERE id=v_run.id;
      INSERT INTO public.agent_actions(run_id,tool_name,args,result)
        VALUES(v_run.id,'mcp_tarefas_revisar','{}',jsonb_build_object('status','rejected','via','conversa'));
    END IF;
    RETURN jsonb_build_object('status','rejected');
  END IF;
  IF v_run.status<>'pending_review' OR v_run.created_at < now()-interval '15 minutes'
  THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  IF jsonb_array_length(v_run.result->'itens') + seguranca.mcp_conversa_usadas(p_usuario) > 5
  THEN RETURN jsonb_build_object('status','precisa_pilar'); END IF;
  -- Age com a identidade da própria conexão do app (dono, app e sessão do pedido), para que
  -- consentimento, permissão e sessão sejam conferidos exatamente como na leitura.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',p_usuario,'session_id',p_session_id,
    'client_id',p_client_id,'role','authenticated')::text,true);
  IF EXISTS(SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=p_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  RETURN seguranca.mcp_tarefas_aplicar(p_run_id,'{}','conversa');
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefas_confirmar(uuid,uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefas_confirmar(uuid,uuid,uuid,uuid,boolean) TO service_role;

-- Desfazer é sempre humano, na Pilar. Só volta o que continua como o pedido deixou.
CREATE FUNCTION public.mcp_tarefas_desfazer(p_run_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid:=auth.uid(); v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE; v_item jsonb; v_n integer:=0; v_linhas integer;
BEGIN
  IF v_usuario IS NULL OR p_run_id IS NULL OR seguranca.eh_app_externo()
    OR NOT seguranca.mcp_sessao_ativa(NULL)
    OR NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false)
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_tarefa_status' AND status='executed' FOR UPDATE;
  IF NOT FOUND OR v_run.result ? 'desfeito_em'
  THEN RAISE EXCEPTION 'Nada a desfazer' USING ERRCODE='22023'; END IF;
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_run.result->'itens') LOOP
    UPDATE public.tarefas SET status=v_item->>'status_anterior'
      WHERE id=(v_item->>'tarefa_id')::uuid AND empresa_id=v_empresa AND status=v_run.result->>'status_destino';
    GET DIAGNOSTICS v_linhas = ROW_COUNT;
    v_n:=v_n+v_linhas;
  END LOOP;
  IF v_n=0 THEN RAISE EXCEPTION 'Essas tarefas já mudaram' USING ERRCODE='40001'; END IF;
  UPDATE public.agent_runs SET result=v_run.result||jsonb_build_object('desfeito_em',now()) WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_tarefas_desfazer','{}',jsonb_build_object('quantidade',v_n));
  RETURN jsonb_build_object('status','desfeito','quantidade',v_n);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefas_desfazer(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefas_desfazer(uuid) TO authenticated;

-- MCP e chat: concluir projeto passa a ser um destino, até 5 mudanças podem ser confirmadas na
-- própria conversa e o que foi aplicado pode ser desfeito na Pilar.
CREATE OR REPLACE FUNCTION public.mcp_projetos_preparar(p_rascunho jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid := (p_rascunho->>'empresa_id')::uuid;
  v_usuario uuid := (p_rascunho->>'usuario_id')::uuid;
  v_client uuid := (p_rascunho->>'client_id')::uuid;
  v_projeto uuid := (p_rascunho->>'projeto_id')::uuid;
  v_chave uuid := (p_rascunho->>'chave_requisicao')::uuid;
  v_destino text := p_rascunho->>'status_destino';
  v_key text;
  v_consent auth.oauth_consents%ROWTYPE;
  v_grant seguranca.mcp_projetos_grants%ROWTYPE;
  v_p public.projetos%ROWTYPE;
  v_run public.agent_runs%ROWTYPE;
BEGIN
  IF v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_projeto IS NULL OR v_chave IS NULL
     OR p_session_id IS NULL OR v_destino IS NULL OR v_destino NOT IN ('Planejamento','Em andamento','Execução','Revisão','Concluído')
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_rascunho) k WHERE k NOT IN ('empresa_id','usuario_id','client_id','projeto_id','chave_requisicao','status_destino'))
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  SELECT c.* INTO v_consent FROM auth.oauth_consents c
    JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=v_usuario AND c.client_id=v_client AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_projetos_grants
    WHERE empresa_id=v_empresa AND usuario_id=v_usuario AND client_id=v_client
      AND consent_id=v_consent.id AND consent_granted_at=v_consent.granted_at AND revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.sessions s WHERE s.id=p_session_id AND s.user_id=v_usuario AND s.oauth_client_id=v_client
    AND s.created_at BETWEEN v_consent.granted_at AND v_grant.habilitado_em
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=v_usuario AND p.empresa_id=v_empresa AND p.desativado_em IS NULL AND p.role IN ('admin','owner','ultra_admin')
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
      AND ('projetos'=ANY(public._universal_features()) OR e.features->'projetos'='true'::jsonb OR p.role='ultra_admin')
    FOR SHARE OF p,e;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=v_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions WHERE empresa_id=v_empresa FOR SHARE;
  IF public.empresa_assinatura_suspensa(v_empresa) THEN RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE='42501'; END IF;
  v_key := 'mcp-projeto-status:'||v_usuario::text||':'||v_client::text||':'||v_chave::text;
  -- Retry anterior retorna o mesmo pedido, inclusive depois da aprovação.
  SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
     AND agent_type='mcp_projeto_status' AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_run.input->>'consent_id' IS DISTINCT FROM v_consent.id::text
       OR (v_run.input->>'grant_habilitado_em')::timestamptz IS DISTINCT FROM v_grant.habilitado_em
       OR v_run.result->>'projeto_id' IS DISTINCT FROM v_projeto::text OR v_run.result->>'status_destino' IS DISTINCT FROM v_destino
    THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
    RETURN jsonb_build_object('id',v_run.id,'status',v_run.status);
  END IF;
  SELECT * INTO v_p FROM public.projetos WHERE id=v_projeto AND empresa_id=v_empresa AND deleted_at IS NULL FOR SHARE;
  IF NOT FOUND OR v_p.status IS NULL OR v_p.status::text NOT IN ('Planejamento','Em andamento','Execução','Revisão')
     OR v_p.status::text=v_destino THEN RAISE EXCEPTION 'Transição indisponível' USING ERRCODE='22023'; END IF;
  INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
  VALUES(v_empresa,v_usuario,'mcp_projeto_status','pending_review','projeto',v_key,
    jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,'consent_id',v_consent.id,'grant_habilitado_em',v_grant.habilitado_em),
    jsonb_build_object('projeto_id',v_projeto,'status_anterior',v_p.status,'status_destino',v_destino,'updated_at',v_p.updated_at,'etapa_id',v_p.etapa_id))
  ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING * INTO v_run;
  IF NOT FOUND THEN
    SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario AND agent_type='mcp_projeto_status' AND idempotency_key=v_key;
    IF NOT FOUND OR v_run.result->>'projeto_id' IS DISTINCT FROM v_projeto::text OR v_run.result->>'status_destino' IS DISTINCT FROM v_destino
      OR v_run.input->>'consent_id' IS DISTINCT FROM v_consent.id::text
      OR (v_run.input->>'grant_habilitado_em')::timestamptz IS DISTINCT FROM v_grant.habilitado_em
    THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
  END IF;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status,
    'status_anterior',v_run.result->>'status_anterior','status_destino',v_destino,
    'projeto_nome',(SELECT nome FROM public.projetos WHERE id=v_projeto AND empresa_id=v_empresa),
    'pode_confirmar_na_conversa', 1 + seguranca.mcp_conversa_usadas(v_usuario) <= 5);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_projetos_preparar(jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_projetos_preparar(jsonb,uuid) TO service_role;

CREATE FUNCTION seguranca.mcp_projetos_aplicar(p_run_id uuid,p_via text)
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
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa AND created_by=v_usuario AND agent_type='mcp_projeto_status' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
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
     OR v_destino IS NULL OR v_destino NOT IN ('Planejamento','Em andamento','Execução','Revisão','Concluído')
     OR v_p.status::text = v_destino OR v_p.status IS NULL OR v_p.status::text NOT IN ('Planejamento','Em andamento','Execução','Revisão')
  THEN RAISE EXCEPTION 'Projeto alterado; prepare novo pedido' USING ERRCODE='40001'; END IF;
  -- Concluir também conclui as disciplinas e grava a data final: guarda como estava para desfazer.
  v_run.result := v_run.result || jsonb_build_object('antes',
    jsonb_build_object('disciplinas',v_p.disciplinas,'data_final',v_p.data_final,'etapa_id',v_p.etapa_id));
  UPDATE public.projetos SET status=v_destino::public.status_projeto WHERE id=v_p.id AND empresa_id=v_empresa RETURNING * INTO v_p;
  IF v_p.status::text IS DISTINCT FROM v_destino THEN RAISE EXCEPTION 'Transição não aplicada'; END IF;
  UPDATE public.agent_runs SET status='executed',entity_id=v_p.id,reviewed_by=v_usuario,reviewed_at=now(),
    result=v_run.result||jsonb_build_object('via',p_via) WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result) VALUES(v_run.id,'mcp_projetos_revisar',v_run.result,jsonb_build_object('status','executed','via',p_via,'projeto_id',v_p.id));
  RETURN jsonb_build_object('status','executed','entity_id',v_p.id);
END;
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_projetos_aplicar(uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.mcp_projetos_revisar(p_run_id uuid,p_aprovar boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid := auth.uid();
  v_empresa uuid := public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE;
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
  RETURN seguranca.mcp_projetos_aplicar(p_run_id,'pilar');
END;
$$;

CREATE FUNCTION public.mcp_projetos_confirmar(p_run_id uuid,p_usuario uuid,p_client_id uuid,p_session_id uuid,p_aprovar boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_run public.agent_runs%ROWTYPE;
BEGIN
  IF p_run_id IS NULL OR p_usuario IS NULL OR p_client_id IS NULL OR p_session_id IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('mcp-conversa:'||p_usuario::text,0));
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND created_by=p_usuario
    AND agent_type='mcp_projeto_status' AND input->>'origem'='mcp' AND input->>'client_id'=p_client_id::text
    AND input->>'session_id'=p_session_id::text FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF v_run.status='executed' THEN RETURN jsonb_build_object('status','executed'); END IF;
  IF NOT COALESCE(p_aprovar,false) THEN
    IF v_run.status='pending_review' THEN
      UPDATE public.agent_runs SET status='rejected',reviewed_by=p_usuario,reviewed_at=now() WHERE id=v_run.id;
      INSERT INTO public.agent_actions(run_id,tool_name,args,result)
        VALUES(v_run.id,'mcp_projetos_revisar','{}',jsonb_build_object('status','rejected','via','conversa'));
    END IF;
    RETURN jsonb_build_object('status','rejected');
  END IF;
  IF v_run.status<>'pending_review' OR v_run.created_at < now()-interval '15 minutes'
  THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  IF 1 + seguranca.mcp_conversa_usadas(p_usuario) > 5 THEN RETURN jsonb_build_object('status','precisa_pilar'); END IF;
  -- Age com a identidade da própria conexão do app (dono, app e sessão do pedido), para que
  -- consentimento, permissão e sessão sejam conferidos exatamente como na leitura.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',p_usuario,'session_id',p_session_id,
    'client_id',p_client_id,'role','authenticated')::text,true);
  IF EXISTS(SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=p_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  RETURN seguranca.mcp_projetos_aplicar(p_run_id,'conversa');
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_projetos_confirmar(uuid,uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_projetos_confirmar(uuid,uuid,uuid,uuid,boolean) TO service_role;

CREATE FUNCTION public.mcp_projetos_desfazer(p_run_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid:=auth.uid(); v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE; v_linhas integer;
BEGIN
  IF v_usuario IS NULL OR p_run_id IS NULL OR seguranca.eh_app_externo()
    OR NOT seguranca.mcp_sessao_ativa(NULL)
    OR NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false)
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_projeto_status' AND status='executed' FOR UPDATE;
  IF NOT FOUND OR v_run.result ? 'desfeito_em'
  THEN RAISE EXCEPTION 'Nada a desfazer' USING ERRCODE='22023'; END IF;
  UPDATE public.projetos SET status=(v_run.result->>'status_anterior')::public.status_projeto,
      etapa_id=(v_run.result#>>'{antes,etapa_id}')::uuid,
      disciplinas=CASE WHEN v_run.result->>'status_destino'='Concluído'
        THEN NULLIF(v_run.result#>'{antes,disciplinas}','null'::jsonb) ELSE disciplinas END,
      data_final=CASE WHEN v_run.result->>'status_destino'='Concluído'
        THEN (v_run.result#>>'{antes,data_final}')::date ELSE data_final END
    WHERE id=(v_run.result->>'projeto_id')::uuid AND empresa_id=v_empresa AND deleted_at IS NULL
      AND status::text=v_run.result->>'status_destino';
  GET DIAGNOSTICS v_linhas = ROW_COUNT;
  IF v_linhas=0 THEN RAISE EXCEPTION 'O projeto já mudou' USING ERRCODE='40001'; END IF;
  UPDATE public.agent_runs SET result=v_run.result||jsonb_build_object('desfeito_em',now()) WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_projetos_desfazer','{}',jsonb_build_object('projeto_id',v_run.result->>'projeto_id'));
  RETURN jsonb_build_object('status','desfeito','quantidade',1);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_projetos_desfazer(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_projetos_desfazer(uuid) TO authenticated;
