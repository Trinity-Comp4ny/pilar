-- MCP task status: per-app opt-in separate from project status, human approval only.
CREATE TABLE seguranca.mcp_tarefas_grants (
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  consent_id uuid NOT NULL,
  consent_granted_at timestamptz NOT NULL,
  habilitado_em timestamptz NOT NULL,
  projeto_habilitado_em timestamptz NOT NULL,
  revogado_em timestamptz,
  PRIMARY KEY (empresa_id, usuario_id, client_id)
);
ALTER TABLE seguranca.mcp_tarefas_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seguranca.mcp_tarefas_grants FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.mcp_tarefas_permissao(p_client_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_empresa uuid:=public.get_user_empresa_id(); v_externo boolean:=seguranca.eh_app_externo();
BEGIN
  IF p_client_id IS NULL OR auth.uid() IS NULL OR NOT public.mcp_projetos_permissao(p_client_id) THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM seguranca.mcp_tarefas_grants g
    JOIN seguranca.mcp_projetos_grants pg ON pg.empresa_id=g.empresa_id
      AND pg.usuario_id=g.usuario_id AND pg.client_id=g.client_id
      AND pg.consent_id=g.consent_id AND pg.habilitado_em=g.projeto_habilitado_em
      AND pg.revogado_em IS NULL
    JOIN auth.oauth_consents c ON c.id=g.consent_id AND c.user_id=g.usuario_id AND c.client_id=g.client_id
      AND c.granted_at=g.consent_granted_at AND c.revoked_at IS NULL
    JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
    JOIN auth.sessions s ON s.user_id=g.usuario_id AND s.oauth_client_id=g.client_id
      AND s.created_at BETWEEN c.granted_at AND g.habilitado_em AND (s.not_after IS NULL OR s.not_after>now())
    WHERE g.empresa_id=v_empresa AND g.usuario_id=auth.uid() AND g.client_id=p_client_id
      AND g.revogado_em IS NULL
      AND (NOT v_externo OR (s.id::text=auth.jwt()->>'session_id' AND auth.jwt()->>'client_id'=p_client_id::text))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefas_permissao(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefas_permissao(uuid) TO authenticated;

CREATE FUNCTION public.mcp_tarefas_definir_permissao(p_client_id uuid,p_permitir boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_empresa uuid:=public.get_user_empresa_id(); v_usuario uuid:=auth.uid();
        v_consent_id uuid; v_granted_at timestamptz; v_now timestamptz;
        v_projeto_habilitado timestamptz;
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL OR p_client_id IS NULL OR p_permitir IS NULL
    OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL)
  THEN RAISE EXCEPTION 'Sessão humana necessária' USING ERRCODE='42501'; END IF;
  IF NOT p_permitir THEN
    UPDATE seguranca.mcp_tarefas_grants SET revogado_em=clock_timestamp()
      WHERE empresa_id=v_empresa AND usuario_id=v_usuario AND client_id=p_client_id AND revogado_em IS NULL;
    RETURN false;
  END IF;
  IF NOT public.mcp_projetos_permissao(p_client_id) THEN
    RAISE EXCEPTION 'Autorize projetos antes de tarefas' USING ERRCODE='42501'; END IF;
  SELECT c.id,c.granted_at INTO v_consent_id,v_granted_at
    FROM auth.oauth_consents c JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=v_usuario AND c.client_id=p_client_id AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  v_now:=clock_timestamp();
  IF v_consent_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.sessions s WHERE s.user_id=v_usuario AND s.oauth_client_id=p_client_id
      AND s.created_at BETWEEN v_granted_at AND v_now AND (s.not_after IS NULL OR s.not_after>v_now)
  ) THEN RAISE EXCEPTION 'Reconecte o app' USING ERRCODE='42501'; END IF;
  SELECT habilitado_em INTO v_projeto_habilitado FROM seguranca.mcp_projetos_grants
    WHERE empresa_id=v_empresa AND usuario_id=v_usuario AND client_id=p_client_id
      AND consent_id=v_consent_id AND consent_granted_at=v_granted_at AND revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consentimento de projetos indisponível' USING ERRCODE='42501'; END IF;
  INSERT INTO seguranca.mcp_tarefas_grants
    (empresa_id,usuario_id,client_id,consent_id,consent_granted_at,habilitado_em,projeto_habilitado_em)
  VALUES(v_empresa,v_usuario,p_client_id,v_consent_id,v_granted_at,v_now,v_projeto_habilitado)
  ON CONFLICT (empresa_id,usuario_id,client_id) DO UPDATE SET
    consent_id=EXCLUDED.consent_id,consent_granted_at=EXCLUDED.consent_granted_at,
    habilitado_em=EXCLUDED.habilitado_em,projeto_habilitado_em=EXCLUDED.projeto_habilitado_em,revogado_em=NULL;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefas_definir_permissao(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefas_definir_permissao(uuid,boolean) TO authenticated;

-- RLS denies forging/altering a privileged run via the Data API.
CREATE POLICY mcp_tarefas_runs_select ON public.agent_runs AS RESTRICTIVE FOR SELECT TO authenticated
  USING(agent_type<>'mcp_tarefa_status' OR
    (created_by=(SELECT auth.uid()) AND NOT (SELECT seguranca.eh_app_externo())
      AND (SELECT public.user_has_feature('projetos','editor'))));
CREATE POLICY mcp_tarefas_runs_insert ON public.agent_runs AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK(agent_type<>'mcp_tarefa_status');
CREATE POLICY mcp_tarefas_runs_update ON public.agent_runs AS RESTRICTIVE FOR UPDATE TO authenticated
  USING(agent_type<>'mcp_tarefa_status') WITH CHECK(agent_type<>'mcp_tarefa_status');
CREATE POLICY mcp_tarefas_runs_delete ON public.agent_runs AS RESTRICTIVE FOR DELETE TO authenticated
  USING(agent_type<>'mcp_tarefa_status');
CREATE POLICY mcp_tarefas_actions_insert ON public.agent_actions AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK(NOT EXISTS(SELECT 1 FROM public.agent_runs r WHERE r.id=run_id AND r.agent_type='mcp_tarefa_status'));

-- Only called by service_role after MCP identity is verified, and rechecks grants transactionally.
CREATE FUNCTION public.mcp_tarefas_preparar(p_rascunho jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid := (p_rascunho->>'empresa_id')::uuid;
  v_usuario uuid := (p_rascunho->>'usuario_id')::uuid;
  v_client uuid := (p_rascunho->>'client_id')::uuid;
  v_tarefa uuid := (p_rascunho->>'tarefa_id')::uuid;
  v_chave uuid := (p_rascunho->>'chave_requisicao')::uuid;
  v_destino text := p_rascunho->>'status_destino';
  v_consent auth.oauth_consents%ROWTYPE;
  v_grant seguranca.mcp_tarefas_grants%ROWTYPE;
  v_t public.tarefas%ROWTYPE;
  v_run public.agent_runs%ROWTYPE;
  v_key text;
BEGIN
  IF v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_tarefa IS NULL OR v_chave IS NULL OR p_session_id IS NULL
    OR v_destino IS NULL OR v_destino NOT IN ('a_fazer','fazendo','concluida')
    OR p_rascunho IS NULL OR jsonb_typeof(p_rascunho)<>'object'
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_rascunho) k WHERE k NOT IN
       ('empresa_id','usuario_id','client_id','tarefa_id','chave_requisicao','status_destino'))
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
  IF FOUND THEN
    IF v_run.input->>'consent_id' IS DISTINCT FROM v_consent.id::text
      OR (v_run.input->>'grant_habilitado_em')::timestamptz IS DISTINCT FROM v_grant.habilitado_em
      OR v_run.result->>'tarefa_id' IS DISTINCT FROM v_tarefa::text
      OR v_run.result->>'status_destino' IS DISTINCT FROM v_destino
    THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
    RETURN jsonb_build_object('id',v_run.id,'status',v_run.status);
  END IF;
  SELECT t.* INTO v_t FROM public.tarefas t JOIN public.projetos p ON p.id=t.projeto_id
    WHERE t.id=v_tarefa AND t.empresa_id=v_empresa AND p.empresa_id=v_empresa AND p.deleted_at IS NULL
      AND p.status IN ('Planejamento','Em andamento','Execução','Revisão') FOR SHARE OF t,p;
  IF NOT FOUND OR v_t.status IS NULL OR v_t.status NOT IN ('a_fazer','fazendo','concluida') OR v_t.status=v_destino
  THEN RAISE EXCEPTION 'Transição de tarefa indisponível' USING ERRCODE='22023'; END IF;
  INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
  VALUES(v_empresa,v_usuario,'mcp_tarefa_status','pending_review','tarefa',v_key,
    jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
      'consent_id',v_consent.id,'grant_habilitado_em',v_grant.habilitado_em),
    jsonb_build_object('tarefa_id',v_t.id,'projeto_id',v_t.projeto_id,'status_anterior',v_t.status,
      'status_destino',v_destino,'updated_at',v_t.updated_at))
  ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING * INTO v_run;
  IF NOT FOUND THEN
    SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
      AND agent_type='mcp_tarefa_status' AND idempotency_key=v_key;
    IF NOT FOUND OR v_run.result->>'tarefa_id' IS DISTINCT FROM v_tarefa::text
      OR v_run.result->>'status_destino' IS DISTINCT FROM v_destino
      OR v_run.input->>'consent_id' IS DISTINCT FROM v_consent.id::text
      OR (v_run.input->>'grant_habilitado_em')::timestamptz IS DISTINCT FROM v_grant.habilitado_em
    THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
  END IF;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefas_preparar(jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefas_preparar(jsonb,uuid) TO service_role;

-- The authenticated Pilar session approves/rejects; OAuth tokens can never invoke.
CREATE FUNCTION public.mcp_tarefas_revisar(p_run_id uuid,p_aprovar boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid:=auth.uid(); v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE; v_grant seguranca.mcp_tarefas_grants%ROWTYPE;
  v_t public.tarefas%ROWTYPE; v_client uuid; v_destino text;
BEGIN
  IF v_usuario IS NULL OR p_run_id IS NULL OR p_aprovar IS NULL OR seguranca.eh_app_externo()
    OR NOT seguranca.mcp_sessao_ativa(NULL)
    OR NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false)
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_tarefa_status' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF p_aprovar AND v_run.status='executed' THEN RETURN jsonb_build_object('status','executed','entity_id',v_run.entity_id); END IF;
  IF NOT p_aprovar AND v_run.status='rejected' THEN RETURN jsonb_build_object('status','rejected'); END IF;
  IF v_run.status<>'pending_review' THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  IF NOT p_aprovar THEN
    UPDATE public.agent_runs SET status='rejected',reviewed_by=v_usuario,reviewed_at=now() WHERE id=v_run.id;
    INSERT INTO public.agent_actions(run_id,tool_name,args,result)
      VALUES(v_run.id,'mcp_tarefas_revisar','{}',jsonb_build_object('status','rejected'));
    RETURN jsonb_build_object('status','rejected');
  END IF;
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
  SELECT t.* INTO v_t FROM public.tarefas t JOIN public.projetos p ON p.id=t.projeto_id
    WHERE t.id=(v_run.result->>'tarefa_id')::uuid AND t.empresa_id=v_empresa
      AND p.empresa_id=v_empresa AND p.id=(v_run.result->>'projeto_id')::uuid AND p.deleted_at IS NULL
      AND p.status IN ('Planejamento','Em andamento','Execução','Revisão') FOR UPDATE OF t,p;
  IF NOT FOUND OR v_t.status IS DISTINCT FROM v_run.result->>'status_anterior'
    OR v_t.updated_at IS DISTINCT FROM (v_run.result->>'updated_at')::timestamptz
    OR v_destino NOT IN ('a_fazer','fazendo','concluida') OR v_t.status=v_destino
  THEN RAISE EXCEPTION 'Tarefa mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;
  UPDATE public.tarefas SET status=v_destino WHERE id=v_t.id AND empresa_id=v_empresa RETURNING * INTO v_t;
  IF v_t.status IS DISTINCT FROM v_destino THEN RAISE EXCEPTION 'Status não aplicado'; END IF;
  UPDATE public.agent_runs SET status='executed',entity_id=v_t.id,reviewed_by=v_usuario,reviewed_at=now() WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_tarefas_revisar',v_run.result,jsonb_build_object('status','executed','tarefa_id',v_t.id));
  RETURN jsonb_build_object('status','executed','entity_id',v_t.id);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefas_revisar(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefas_revisar(uuid,boolean) TO authenticated;
