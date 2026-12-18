-- SPEC 151: opt-in da Pilar separado do consentimento OAuth padrão.
-- Nenhuma permissão de escrita da Data API/Storage é concedida.
-- A tabela fica fora dos schemas expostos, sem acesso direto dos clientes.
CREATE TABLE seguranca.mcp_projetos_grants (
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  consent_id uuid NOT NULL,
  consent_granted_at timestamptz NOT NULL,
  habilitado_em timestamptz NOT NULL,
  revogado_em timestamptz,
  PRIMARY KEY (empresa_id, usuario_id, client_id)
);
ALTER TABLE seguranca.mcp_projetos_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE seguranca.mcp_projetos_grants FROM PUBLIC, anon, authenticated, service_role;

-- Regra de escrita efetiva: gestor ativo com feature de projetos
-- disponível, empresa não excluída e fora da janela somente leitura/suspensão.
CREATE FUNCTION seguranca.mcp_projetos_pode_preparar(p_empresa_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND p_empresa_id = public.get_user_empresa_id()
    AND EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.empresa_id=p_empresa_id
        AND p.desativado_em IS NULL AND p.role IN ('admin','owner','ultra_admin')
    )
    AND NOT EXISTS (SELECT 1 FROM public.impersonation_sessions i
      WHERE i.admin_id=auth.uid() AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
    AND public.user_has_feature('projetos', 'editor')
    AND EXISTS (
      SELECT 1 FROM public.empresas e
      WHERE e.id = p_empresa_id AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
    )
    AND NOT public.empresa_assinatura_suspensa(p_empresa_id);
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_projetos_pode_preparar(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Consulta tanto para a futura UI de conexões quanto para o servidor MCP.
-- Devolve só um booleano sobre o próprio usuário, nunca credenciais ou grants
-- de terceiros. STABLE permite GET com o token externo sem relaxar a trava.
CREATE FUNCTION public.mcp_projetos_permissao(p_client_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_externo boolean := seguranca.eh_app_externo();
BEGIN
  IF p_client_id IS NULL OR auth.uid() IS NULL OR
     NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa), false) THEN
    RETURN false;
  END IF;
  IF v_externo THEN
    IF auth.jwt()->>'client_id' IS DISTINCT FROM p_client_id::text
       OR NOT seguranca.mcp_sessao_ativa(p_client_id) THEN RETURN false; END IF;
  ELSIF NOT seguranca.mcp_sessao_ativa(NULL) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM seguranca.mcp_projetos_grants g
    JOIN auth.oauth_consents c ON c.id = g.consent_id AND c.user_id = g.usuario_id
      AND c.client_id = g.client_id AND c.granted_at = g.consent_granted_at
      AND c.revoked_at IS NULL
    JOIN auth.oauth_clients a ON a.id = c.client_id AND a.deleted_at IS NULL
    JOIN auth.sessions s ON s.user_id = g.usuario_id AND s.oauth_client_id = g.client_id
      AND s.created_at >= c.granted_at AND s.created_at <= g.habilitado_em
      AND (s.not_after IS NULL OR s.not_after > now())
    WHERE g.empresa_id = v_empresa AND g.usuario_id = auth.uid()
      AND g.client_id = p_client_id AND g.revogado_em IS NULL
      AND (NOT v_externo OR s.id::text = auth.jwt()->>'session_id')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_projetos_permissao(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mcp_projetos_permissao(uuid) TO authenticated;

-- A sessão humana concede/revoga apenas seu próprio app/escritório. Não usa
-- flags editáveis pelo usuário, nem aceita uid/empresa por argumento.
-- Revogar é permitido mesmo depois de perder acesso projetos ou assinatura.
CREATE FUNCTION public.mcp_projetos_definir_permissao(p_client_id uuid, p_permitir boolean)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := auth.uid();
  v_empresa uuid := public.get_user_empresa_id();
  v_consent_id uuid;
  v_granted_at timestamptz;
  v_agora timestamptz;
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL OR p_client_id IS NULL OR p_permitir IS NULL
     OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL) THEN
    RAISE EXCEPTION 'Sessão da Pilar necessária' USING ERRCODE = '42501';
  END IF;
  IF NOT p_permitir THEN
    UPDATE seguranca.mcp_projetos_grants SET revogado_em = clock_timestamp()
    WHERE empresa_id = v_empresa AND usuario_id = v_usuario AND client_id = p_client_id
      AND revogado_em IS NULL;
    RETURN false;
  END IF;
  IF NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa), false) THEN
    RAISE EXCEPTION 'Sem acesso a projetos para preparar solicitações' USING ERRCODE = '42501';
  END IF;

  SELECT c.id, c.granted_at INTO v_consent_id, v_granted_at
  FROM auth.oauth_consents c JOIN auth.oauth_clients a ON a.id = c.client_id
  WHERE c.user_id = v_usuario AND c.client_id = p_client_id AND c.revoked_at IS NULL
    AND a.deleted_at IS NULL
  ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c, a;
  v_agora := clock_timestamp();
  IF v_consent_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.sessions s
    WHERE s.user_id = v_usuario AND s.oauth_client_id = p_client_id
      AND s.created_at >= v_granted_at AND s.created_at <= v_agora AND (s.not_after IS NULL OR s.not_after > now())
  ) THEN
    RAISE EXCEPTION 'Conecte o aplicativo antes de conceder acesso' USING ERRCODE = '42501';
  END IF;

  INSERT INTO seguranca.mcp_projetos_grants
    (empresa_id, usuario_id, client_id, consent_id, consent_granted_at, habilitado_em, revogado_em)
  VALUES (v_empresa, v_usuario, p_client_id, v_consent_id, v_granted_at, v_agora, NULL)
  ON CONFLICT (empresa_id, usuario_id, client_id) DO UPDATE SET
    consent_id = EXCLUDED.consent_id, consent_granted_at = EXCLUDED.consent_granted_at,
    habilitado_em = EXCLUDED.habilitado_em, revogado_em = NULL;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_projetos_definir_permissao(uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mcp_projetos_definir_permissao(uuid, boolean) TO authenticated;

-- SPEC 151: reserve o novo tipo de run ao backend, antes de registrar a tool MCP.
-- Políticas restritivas complementam (não substituem) as atuais de tenant e autor.
-- Sessões OAuth externas não leem o rascunho pelo PostgREST; a confirmação será
-- humana. Mesmo o autor perde a visibilidade ao perder acesso a projetos.
CREATE POLICY mcp_projetos_runs_select ON public.agent_runs
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    agent_type <> 'mcp_projeto_status'
    OR (created_by = (SELECT auth.uid())
        AND (SELECT public.user_has_feature('projetos','editor'))
        AND NOT (SELECT seguranca.eh_app_externo()))
  );

-- Nenhum cliente direto pode fabricar, converter, editar ou apagar este tipo.
-- O service_role continua responsável pelo preparo; a futura RPC de aprovação
-- terá seu próprio bloqueio transacional e validação de sessão/permissão.
CREATE POLICY mcp_projetos_runs_insert ON public.agent_runs
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (agent_type <> 'mcp_projeto_status');

CREATE POLICY mcp_projetos_runs_update ON public.agent_runs
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (agent_type <> 'mcp_projeto_status')
  WITH CHECK (agent_type <> 'mcp_projeto_status');

CREATE POLICY mcp_projetos_runs_delete ON public.agent_runs
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (agent_type <> 'mcp_projeto_status');

-- A trilha do novo tipo também não pode ser fabricada pelo autor do run.
CREATE POLICY mcp_projetos_actions_insert ON public.agent_actions
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    NOT EXISTS (
      SELECT 1 FROM public.agent_runs r
      WHERE r.id = run_id AND r.agent_type = 'mcp_projeto_status'
    )
  );

-- Preparação exclusiva do backend. O pedido registra estado anterior e timestamp
-- sob lock; não altera projeto, etapa, disciplina, prazo nem data de conclusão.
CREATE FUNCTION public.mcp_projetos_preparar(p_rascunho jsonb,p_session_id uuid)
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
     OR p_session_id IS NULL OR v_destino IS NULL OR v_destino NOT IN ('Planejamento','Em andamento','Execução','Revisão')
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
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_projetos_preparar(jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_projetos_preparar(jsonb,uuid) TO service_role;

-- Só a sessão humana do autor decide. Conexão revogada ou projeto modificado
-- após a leitura impede a aprovação. As regras já existentes de etapa/status
-- e histórico rodam normalmente; não há atualização de disciplinas.
CREATE FUNCTION public.mcp_projetos_revisar(p_run_id uuid,p_aprovar boolean)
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
  v_client := (v_run.input->>'client_id')::uuid;
  IF v_run.input->>'origem' IS DISTINCT FROM 'mcp' OR NOT public.mcp_projetos_permissao(v_client)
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
  -- Lock de perfil, empresa e assinatura: revalidação após concorrência com revogação.
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=v_usuario AND p.empresa_id=v_empresa AND p.desativado_em IS NULL AND p.role IN ('admin','owner','ultra_admin')
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL FOR SHARE OF p,e;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions WHERE empresa_id=v_empresa FOR SHARE;
  IF NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false) OR NOT public.mcp_projetos_permissao(v_client)
  THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  v_destino := v_run.result->>'status_destino';
  SELECT * INTO v_p FROM public.projetos WHERE id=(v_run.result->>'projeto_id')::uuid AND empresa_id=v_empresa AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR v_p.status::text IS DISTINCT FROM v_run.result->>'status_anterior'
     OR v_p.updated_at IS DISTINCT FROM (v_run.result->>'updated_at')::timestamptz
     OR v_p.etapa_id IS DISTINCT FROM (v_run.result->>'etapa_id')::uuid
     OR v_destino IS NULL OR v_destino NOT IN ('Planejamento','Em andamento','Execução','Revisão')
     OR v_p.status IS NULL OR v_p.status::text NOT IN ('Planejamento','Em andamento','Execução','Revisão')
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
