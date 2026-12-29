-- MCP: criar um lead e mudar a etapa dele. Permissão própria (Leads), confirmação na conversa,
-- o mesmo limite de mudanças e desfazer na Pilar. Ganho, Perdido e valor ficam na Pilar.
CREATE TABLE seguranca.mcp_leads_grants (
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  consent_id uuid NOT NULL,
  consent_granted_at timestamptz NOT NULL,
  habilitado_em timestamptz NOT NULL,
  revogado_em timestamptz,
  PRIMARY KEY (empresa_id, usuario_id, client_id)
);
ALTER TABLE seguranca.mcp_leads_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seguranca.mcp_leads_grants FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.mcp_leads_permissao(p_client_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_empresa uuid:=public.get_user_empresa_id(); v_externo boolean:=seguranca.eh_app_externo();
BEGIN
  IF p_client_id IS NULL OR auth.uid() IS NULL OR v_empresa IS NULL
    OR NOT public.user_has_feature('leads','editor') THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM seguranca.mcp_leads_grants g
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
REVOKE ALL ON FUNCTION public.mcp_leads_permissao(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_leads_permissao(uuid) TO authenticated;

CREATE FUNCTION public.mcp_leads_definir_permissao(p_client_id uuid,p_permitir boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_empresa uuid:=public.get_user_empresa_id(); v_usuario uuid:=auth.uid();
        v_consent_id uuid; v_granted_at timestamptz; v_now timestamptz;
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL OR p_client_id IS NULL OR p_permitir IS NULL
    OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL)
  THEN RAISE EXCEPTION 'Sessão humana necessária' USING ERRCODE='42501'; END IF;
  IF NOT p_permitir THEN
    UPDATE seguranca.mcp_leads_grants SET revogado_em=clock_timestamp()
      WHERE empresa_id=v_empresa AND usuario_id=v_usuario AND client_id=p_client_id AND revogado_em IS NULL;
    RETURN false;
  END IF;
  IF NOT public.user_has_feature('leads','editor') THEN
    RAISE EXCEPTION 'Sem acesso a leads' USING ERRCODE='42501'; END IF;
  SELECT c.id,c.granted_at INTO v_consent_id,v_granted_at
    FROM auth.oauth_consents c JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=v_usuario AND c.client_id=p_client_id AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  v_now:=clock_timestamp();
  IF v_consent_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.sessions s WHERE s.user_id=v_usuario AND s.oauth_client_id=p_client_id
      AND s.created_at BETWEEN v_granted_at AND v_now AND (s.not_after IS NULL OR s.not_after>v_now)
  ) THEN RAISE EXCEPTION 'Reconecte o app' USING ERRCODE='42501'; END IF;
  INSERT INTO seguranca.mcp_leads_grants(empresa_id,usuario_id,client_id,consent_id,consent_granted_at,habilitado_em)
  VALUES(v_empresa,v_usuario,p_client_id,v_consent_id,v_granted_at,v_now)
  ON CONFLICT (empresa_id,usuario_id,client_id) DO UPDATE SET
    consent_id=EXCLUDED.consent_id,consent_granted_at=EXCLUDED.consent_granted_at,
    habilitado_em=EXCLUDED.habilitado_em,revogado_em=NULL;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_leads_definir_permissao(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_leads_definir_permissao(uuid,boolean) TO authenticated;

-- As exigências num lugar só, para preparar e aplicar.
CREATE FUNCTION seguranca.mcp_lead_exigir(p_empresa uuid,p_usuario uuid,p_client uuid,p_session uuid,
  OUT consent_id uuid,OUT habilitado_em timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_consent auth.oauth_consents%ROWTYPE;
  v_grant seguranca.mcp_leads_grants%ROWTYPE;
BEGIN
  SELECT c.* INTO v_consent FROM auth.oauth_consents c JOIN auth.oauth_clients a
    ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=p_usuario AND c.client_id=p_client AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consentimento indisponível' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_leads_grants g
    WHERE g.empresa_id=p_empresa AND g.usuario_id=p_usuario AND g.client_id=p_client
      AND g.consent_id=v_consent.id AND g.consent_granted_at=v_consent.granted_at AND g.revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão de leads indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_usuario
    AND s.oauth_client_id=p_client AND s.created_at BETWEEN v_consent.granted_at AND v_grant.habilitado_em
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão OAuth indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=p_usuario AND p.empresa_id=p_empresa AND p.desativado_em IS NULL
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
      AND ('leads'=ANY(public._universal_features()) OR e.features->'leads'='true'::jsonb OR p.role='ultra_admin')
    FOR SHARE OF p,e;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=p_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Sem acesso a leads' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions WHERE empresa_id=p_empresa FOR SHARE;
  IF public.empresa_assinatura_suspensa(p_empresa) THEN RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE='42501'; END IF;
  consent_id:=v_consent.id;
  habilitado_em:=v_grant.habilitado_em;
END;
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_lead_exigir(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.mcp_lead_preparar(p_rascunho jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid := (p_rascunho->>'empresa_id')::uuid;
  v_usuario uuid := (p_rascunho->>'usuario_id')::uuid;
  v_client uuid := (p_rascunho->>'client_id')::uuid;
  v_chave uuid := (p_rascunho->>'chave_requisicao')::uuid;
  v_lead uuid := (p_rascunho->>'lead_id')::uuid;
  v_etapa_nome text := lower(btrim(p_rascunho->>'etapa'));
  v_pedido jsonb := p_rascunho - ARRAY['empresa_id','usuario_id','client_id','chave_requisicao'];
  v_exigido record;
  v_l public.leads%ROWTYPE;
  v_etapa public.lead_etapas%ROWTYPE;
  v_ids uuid[];
  v_antes jsonb;
  v_depois jsonb;
  v_run public.agent_runs%ROWTYPE;
  v_key text;
BEGIN
  IF p_rascunho IS NULL OR jsonb_typeof(p_rascunho)<>'object' OR p_session_id IS NULL
    OR v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_chave IS NULL
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_rascunho) k WHERE k NOT IN
       ('empresa_id','usuario_id','client_id','chave_requisicao','lead_id','etapa','nome','empresa_lead','email','contato','origem'))
    OR (v_lead IS NULL AND COALESCE(char_length(btrim(p_rascunho->>'nome')),0) NOT BETWEEN 1 AND 200)
    OR (v_lead IS NOT NULL AND (v_etapa_nome IS NULL OR p_rascunho ?| ARRAY['nome','empresa_lead','email','contato','origem']))
    OR EXISTS(SELECT 1 FROM jsonb_each_text(v_pedido) c WHERE char_length(c.value)>200)
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_exigido FROM seguranca.mcp_lead_exigir(v_empresa,v_usuario,v_client,p_session_id);

  v_key:='mcp-lead:'||v_usuario::text||':'||v_client::text||':'||v_chave::text;
  SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
    AND agent_type='mcp_lead' AND idempotency_key=v_key;
  IF NOT FOUND THEN
    IF v_lead IS NOT NULL THEN
      SELECT * INTO v_l FROM public.leads WHERE id=v_lead AND empresa_id=v_empresa AND deleted_at IS NULL
        AND status NOT IN ('Ganho','Perdido') FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Lead indisponível' USING ERRCODE='22023'; END IF;
    END IF;

    -- Nome da coluna manda; sem ele, o status, desde que só uma coluna sirva. Ganho e Perdido ficam fora.
    IF v_etapa_nome IS NOT NULL THEN
      SELECT array_agg(id) INTO v_ids FROM public.lead_etapas
        WHERE empresa_id=v_empresa AND bucket NOT IN ('Ganho','Perdido') AND lower(nome)=v_etapa_nome;
      IF v_ids IS NULL THEN
        SELECT array_agg(id) INTO v_ids FROM public.lead_etapas
          WHERE empresa_id=v_empresa AND bucket NOT IN ('Ganho','Perdido') AND lower(bucket)=v_etapa_nome;
      END IF;
      IF COALESCE(cardinality(v_ids),0)<>1 THEN
        RETURN jsonb_build_object('status','etapa_indefinida','opcoes',COALESCE((SELECT jsonb_agg(nome ORDER BY ordem)
          FROM public.lead_etapas WHERE empresa_id=v_empresa AND bucket NOT IN ('Ganho','Perdido')),'[]'::jsonb));
      END IF;
      SELECT * INTO v_etapa FROM public.lead_etapas WHERE id=v_ids[1];
    ELSE
      SELECT * INTO v_etapa FROM public.lead_etapas WHERE empresa_id=v_empresa AND bucket NOT IN ('Ganho','Perdido')
        ORDER BY (bucket<>'Novo'),ordem,created_at LIMIT 1;
    END IF;

    v_depois := jsonb_strip_nulls(jsonb_build_object(
      'nome',btrim(p_rascunho->>'nome'),'empresa_lead',btrim(p_rascunho->>'empresa_lead'),
      'email',btrim(p_rascunho->>'email'),'contato',btrim(p_rascunho->>'contato'),
      'origem',btrim(p_rascunho->>'origem'),'etapa',v_etapa.nome,'etapa_id',v_etapa.id));
    IF v_lead IS NOT NULL THEN
      SELECT jsonb_build_object('etapa',e.nome,'etapa_id',v_l.etapa_id,'updated_at',v_l.updated_at)
        INTO v_antes FROM (SELECT 1) x LEFT JOIN public.lead_etapas e ON e.id=v_l.etapa_id;
    END IF;

    INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
    VALUES(v_empresa,v_usuario,'mcp_lead','pending_review','lead',v_key,
      jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
        'consent_id',v_exigido.consent_id,'grant_habilitado_em',v_exigido.habilitado_em,'pedido',v_pedido),
      jsonb_build_object('acao',CASE WHEN v_lead IS NULL THEN 'criar' ELSE 'mover' END,'lead_id',v_lead,
        'lead',COALESCE(v_l.nome,v_depois->>'nome'),'antes',v_antes,'depois',v_depois))
    ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING * INTO v_run;
    IF NOT FOUND THEN
      SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
        AND agent_type='mcp_lead' AND idempotency_key=v_key;
    END IF;
  END IF;
  IF v_run.id IS NULL OR v_run.input->>'consent_id' IS DISTINCT FROM v_exigido.consent_id::text
    OR (v_run.input->>'grant_habilitado_em')::timestamptz IS DISTINCT FROM v_exigido.habilitado_em
    OR v_run.input->'pedido' IS DISTINCT FROM v_pedido
  THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status,'mudanca',v_run.result,
    'pode_confirmar_na_conversa',1 + seguranca.mcp_conversa_usadas(v_usuario) <= 5);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_lead_preparar(jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_lead_preparar(jsonb,uuid) TO service_role;

CREATE FUNCTION public.mcp_lead_confirmar(p_run_id uuid,p_usuario uuid,p_client_id uuid,p_session_id uuid,p_aprovar boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_run public.agent_runs%ROWTYPE;
  v_exigido record;
  v_l public.leads%ROWTYPE;
  v_d jsonb;
BEGIN
  IF p_run_id IS NULL OR p_usuario IS NULL OR p_client_id IS NULL OR p_session_id IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('mcp-conversa:'||p_usuario::text,0));
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND created_by=p_usuario
    AND agent_type='mcp_lead' AND input->>'client_id'=p_client_id::text
    AND input->>'session_id'=p_session_id::text FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF v_run.status='executed' THEN RETURN jsonb_build_object('status','executed'); END IF;
  IF NOT COALESCE(p_aprovar,false) THEN
    IF v_run.status='pending_review' THEN
      UPDATE public.agent_runs SET status='rejected',reviewed_by=p_usuario,reviewed_at=now() WHERE id=v_run.id;
      INSERT INTO public.agent_actions(run_id,tool_name,args,result)
        VALUES(v_run.id,'mcp_lead','{}',jsonb_build_object('status','rejected','via','conversa'));
    END IF;
    RETURN jsonb_build_object('status','rejected');
  END IF;
  IF v_run.status<>'pending_review' OR v_run.created_at < now()-interval '15 minutes'
  THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  IF 1 + seguranca.mcp_conversa_usadas(p_usuario) > 5 THEN RETURN jsonb_build_object('status','limite'); END IF;
  SELECT * INTO v_exigido FROM seguranca.mcp_lead_exigir(v_run.empresa_id,p_usuario,p_client_id,p_session_id);
  IF v_run.input->>'consent_id' IS DISTINCT FROM v_exigido.consent_id::text
    OR (v_run.input->>'grant_habilitado_em')::timestamptz IS DISTINCT FROM v_exigido.habilitado_em
  THEN RAISE EXCEPTION 'Permissão revogada' USING ERRCODE='42501'; END IF;
  -- Gatilhos (autor, limite de leads do plano) usam quem está autenticado: o dono do pedido.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',p_usuario,'session_id',p_session_id,
    'client_id',p_client_id,'role','authenticated')::text,true);

  v_d:=v_run.result->'depois';
  PERFORM 1 FROM public.lead_etapas e WHERE e.id=(v_d->>'etapa_id')::uuid AND e.empresa_id=v_run.empresa_id
    AND e.bucket NOT IN ('Ganho','Perdido') FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Etapa mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;

  IF v_run.result->>'acao'='criar' THEN
    INSERT INTO public.leads(empresa_id,nome,empresa_lead,email,contato,origem,etapa_id)
    VALUES(v_run.empresa_id,v_d->>'nome',v_d->>'empresa_lead',v_d->>'email',v_d->>'contato',v_d->>'origem',
      (v_d->>'etapa_id')::uuid)
    RETURNING * INTO v_l;
  ELSE
    SELECT * INTO v_l FROM public.leads WHERE id=(v_run.result->>'lead_id')::uuid
      AND empresa_id=v_run.empresa_id AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND OR v_l.updated_at IS DISTINCT FROM (v_run.result->'antes'->>'updated_at')::timestamptz
    THEN RAISE EXCEPTION 'Lead mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;
    UPDATE public.leads SET etapa_id=(v_d->>'etapa_id')::uuid WHERE id=v_l.id RETURNING * INTO v_l;
  END IF;

  UPDATE public.agent_runs SET status='executed',reviewed_by=p_usuario,reviewed_at=now(),
      result=v_run.result || jsonb_build_object('lead_id',v_l.id,'updated_at',v_l.updated_at,'via','conversa')
    WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_lead',v_run.result,jsonb_build_object('status','executed','via','conversa','lead_id',v_l.id));
  RETURN jsonb_build_object('status','executed','lead_id',v_l.id);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_lead_confirmar(uuid,uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_lead_confirmar(uuid,uuid,uuid,uuid,boolean) TO service_role;

-- Desfazer é humano, na Pilar, e só vale se ninguém mexeu no lead depois.
CREATE FUNCTION public.mcp_lead_desfazer(p_run_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid:=auth.uid(); v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE; v_l public.leads%ROWTYPE;
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL OR p_run_id IS NULL OR seguranca.eh_app_externo()
    OR NOT seguranca.mcp_sessao_ativa(NULL) OR NOT public.user_has_feature('leads','editor')
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_lead' AND status='executed' FOR UPDATE;
  IF NOT FOUND OR v_run.result ? 'desfeito_em'
  THEN RAISE EXCEPTION 'Nada a desfazer' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_l FROM public.leads WHERE id=(v_run.result->>'lead_id')::uuid AND empresa_id=v_empresa
    AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR v_l.updated_at IS DISTINCT FROM (v_run.result->>'updated_at')::timestamptz
  THEN RAISE EXCEPTION 'Esse lead já mudou' USING ERRCODE='40001'; END IF;
  IF v_run.result->>'acao'='criar' THEN
    UPDATE public.leads SET deleted_at=now() WHERE id=v_l.id;
  ELSE
    UPDATE public.leads SET etapa_id=(v_run.result->'antes'->>'etapa_id')::uuid WHERE id=v_l.id;
  END IF;
  UPDATE public.agent_runs SET result=v_run.result||jsonb_build_object('desfeito_em',now()) WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_lead_desfazer','{}',jsonb_build_object('lead_id',v_l.id));
  RETURN jsonb_build_object('status','desfeito','quantidade',1);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_lead_desfazer(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_lead_desfazer(uuid) TO authenticated;

-- O novo tipo conta no limite da conversa e segue fechado para escrita direta, como os outros.
CREATE OR REPLACE FUNCTION seguranca.mcp_conversa_usadas(p_usuario uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT COALESCE(sum(CASE WHEN jsonb_typeof(r.result->'itens')='array'
      THEN jsonb_array_length(r.result->'itens') ELSE 1 END),0)::integer
  FROM public.agent_runs r
  WHERE r.created_by=p_usuario AND r.status='executed' AND r.result->>'via'='conversa'
    AND r.agent_type IN ('mcp_tarefa_status','mcp_projeto_status','mcp_tarefa_edicao','mcp_lead')
    AND r.reviewed_at > now() - interval '5 minutes';
$$;

CREATE POLICY mcp_lead_runs_select ON public.agent_runs AS RESTRICTIVE FOR SELECT TO authenticated
  USING(agent_type<>'mcp_lead' OR
    (created_by=(SELECT auth.uid()) AND NOT (SELECT seguranca.eh_app_externo())
      AND (SELECT public.user_has_feature('leads','editor'))));
CREATE POLICY mcp_lead_runs_insert ON public.agent_runs AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK(agent_type<>'mcp_lead');
CREATE POLICY mcp_lead_runs_update ON public.agent_runs AS RESTRICTIVE FOR UPDATE TO authenticated
  USING(agent_type<>'mcp_lead') WITH CHECK(agent_type<>'mcp_lead');
CREATE POLICY mcp_lead_runs_delete ON public.agent_runs AS RESTRICTIVE FOR DELETE TO authenticated
  USING(agent_type<>'mcp_lead');

CREATE OR REPLACE FUNCTION seguranca.mcp_agent_action_insert_permitido(p_run_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
BEGIN
  IF v_empresa IS NULL OR auth.uid() IS NULL OR p_run_id IS NULL
    OR seguranca.eh_app_externo()
  THEN RETURN false; END IF;
  RETURN NOT EXISTS (
    SELECT 1 FROM public.agent_runs r
    WHERE r.id = p_run_id AND r.empresa_id = v_empresa
      AND r.agent_type IN ('mcp_lancamento_financeiro', 'mcp_projeto_status', 'mcp_tarefa_status', 'mcp_tarefa_edicao', 'mcp_lead')
  );
END;
$$;
