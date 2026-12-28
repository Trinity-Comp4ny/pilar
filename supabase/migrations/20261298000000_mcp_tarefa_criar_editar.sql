-- MCP: criar e editar uma tarefa (título, prazo, responsável). Nada é aplicado sem a confirmação
-- na conversa; conta no mesmo limite de mudanças e pode ser desfeito na Pilar.

-- As mesmas exigências da mudança de status, num lugar só para preparar e aplicar.
CREATE FUNCTION seguranca.mcp_tarefa_exigir(p_empresa uuid,p_usuario uuid,p_client uuid,p_session uuid,
  OUT consent_id uuid,OUT habilitado_em timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_consent auth.oauth_consents%ROWTYPE;
  v_grant seguranca.mcp_tarefas_grants%ROWTYPE;
BEGIN
  SELECT c.* INTO v_consent FROM auth.oauth_consents c JOIN auth.oauth_clients a
    ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=p_usuario AND c.client_id=p_client AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consentimento indisponível' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_tarefas_grants g
    WHERE g.empresa_id=p_empresa AND g.usuario_id=p_usuario AND g.client_id=p_client
      AND g.consent_id=v_consent.id AND g.consent_granted_at=v_consent.granted_at AND g.revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão de tarefas indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM seguranca.mcp_projetos_grants g WHERE g.empresa_id=p_empresa
    AND g.usuario_id=p_usuario AND g.client_id=p_client AND g.consent_id=v_consent.id
    AND g.consent_granted_at=v_consent.granted_at AND g.revogado_em IS NULL
    AND g.habilitado_em=v_grant.projeto_habilitado_em FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão de projetos indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_usuario
    AND s.oauth_client_id=p_client AND s.created_at BETWEEN v_consent.granted_at AND v_grant.habilitado_em
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão OAuth indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=p_usuario AND p.empresa_id=p_empresa AND p.desativado_em IS NULL
      AND p.role IN ('admin','owner','ultra_admin') AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
      AND ('projetos'=ANY(public._universal_features()) OR e.features->'projetos'='true'::jsonb OR p.role='ultra_admin')
    FOR SHARE OF p,e;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=p_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Permissão da gestão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions WHERE empresa_id=p_empresa FOR SHARE;
  IF public.empresa_assinatura_suspensa(p_empresa) THEN RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE='42501'; END IF;
  consent_id:=v_consent.id;
  habilitado_em:=v_grant.habilitado_em;
END;
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_tarefa_exigir(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.mcp_tarefa_edicao_preparar(p_rascunho jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid := (p_rascunho->>'empresa_id')::uuid;
  v_usuario uuid := (p_rascunho->>'usuario_id')::uuid;
  v_client uuid := (p_rascunho->>'client_id')::uuid;
  v_chave uuid := (p_rascunho->>'chave_requisicao')::uuid;
  v_tarefa uuid := (p_rascunho->>'tarefa_id')::uuid;
  v_projeto uuid := (p_rascunho->>'projeto_id')::uuid;
  v_titulo text := btrim(p_rascunho->>'titulo');
  v_nome text := lower(btrim(p_rascunho->>'responsavel'));
  v_pedido jsonb := p_rascunho - ARRAY['empresa_id','usuario_id','client_id','chave_requisicao'];
  v_acao text;
  v_exigido record;
  v_t public.tarefas%ROWTYPE;
  v_projeto_nome text;
  v_antes jsonb;
  v_depois jsonb := '{}';
  v_pessoa uuid;
  v_opcoes jsonb;
  v_run public.agent_runs%ROWTYPE;
  v_key text;
BEGIN
  IF p_rascunho IS NULL OR jsonb_typeof(p_rascunho)<>'object' OR p_session_id IS NULL
    OR v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_chave IS NULL
    OR (v_tarefa IS NULL) = (v_projeto IS NULL)
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_rascunho) k WHERE k NOT IN
       ('empresa_id','usuario_id','client_id','chave_requisicao','tarefa_id','projeto_id','titulo','prazo','responsavel'))
    OR (p_rascunho ? 'titulo' AND (v_titulo IS NULL OR char_length(v_titulo) NOT BETWEEN 1 AND 200))
    OR (v_tarefa IS NULL AND NOT p_rascunho ? 'titulo')
    OR (v_tarefa IS NOT NULL AND NOT p_rascunho ?| ARRAY['titulo','prazo','responsavel'])
    OR (p_rascunho->>'responsavel' IS NOT NULL AND v_nome='')
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  v_acao := CASE WHEN v_tarefa IS NULL THEN 'criar' ELSE 'editar' END;
  SELECT * INTO v_exigido FROM seguranca.mcp_tarefa_exigir(v_empresa,v_usuario,v_client,p_session_id);

  v_key:='mcp-tarefa-edicao:'||v_usuario::text||':'||v_client::text||':'||v_chave::text;
  SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
    AND agent_type='mcp_tarefa_edicao' AND idempotency_key=v_key;
  IF NOT FOUND THEN
    IF v_tarefa IS NOT NULL THEN
      SELECT t.* INTO v_t FROM public.tarefas t WHERE t.id=v_tarefa AND t.empresa_id=v_empresa FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Tarefa indisponível' USING ERRCODE='22023'; END IF;
      v_projeto := v_t.projeto_id;
    END IF;
    SELECT p.nome INTO v_projeto_nome FROM public.projetos p
      WHERE p.id=v_projeto AND p.empresa_id=v_empresa AND p.deleted_at IS NULL
        AND p.status IN ('Planejamento','Em andamento','Execução','Revisão') FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Projeto indisponível' USING ERRCODE='22023'; END IF;

    IF p_rascunho ? 'titulo' THEN v_depois := v_depois || jsonb_build_object('titulo',v_titulo); END IF;
    IF p_rascunho ? 'prazo' THEN
      v_depois := v_depois || jsonb_build_object('prazo',(p_rascunho->>'prazo')::date);
    END IF;
    IF p_rascunho ? 'responsavel' THEN
      IF v_nome IS NOT NULL THEN
        -- Nome completo manda; sem ele, o começo do nome, desde que só uma pessoa sirva.
        WITH gente AS (
          SELECT g.id, btrim(concat_ws(' ',g.primeiro_nome,g.sobrenome)) AS nome
            FROM public.pessoas g
            WHERE g.empresa_id=v_empresa AND g.deleted_at IS NULL AND g.data_demissao IS NULL
        ), exatos AS (SELECT * FROM gente WHERE lower(nome)=v_nome),
        servem AS (
          SELECT * FROM exatos
          UNION ALL
          SELECT * FROM gente WHERE starts_with(lower(nome),v_nome) AND NOT EXISTS(SELECT 1 FROM exatos)
        )
        SELECT (array_agg(id))[1], jsonb_agg(nome ORDER BY nome) INTO v_pessoa, v_opcoes FROM servem;
        IF v_opcoes IS NULL OR jsonb_array_length(v_opcoes)<>1 THEN
          RETURN jsonb_build_object('status','responsavel_indefinido','opcoes',COALESCE(v_opcoes,'[]'::jsonb));
        END IF;
      END IF;
      v_depois := v_depois || jsonb_build_object('responsavel_id',v_pessoa,'responsavel',v_opcoes->>0);
    END IF;

    IF v_tarefa IS NOT NULL THEN
      SELECT jsonb_build_object('titulo',v_t.titulo,'prazo',v_t.prazo,'responsavel_id',v_t.responsavel_id,
          'updated_at',v_t.updated_at,
          'responsaveis',COALESCE(jsonb_agg(r.pessoa_id),'[]'::jsonb),
          'responsavel',string_agg(btrim(concat_ws(' ',g.primeiro_nome,g.sobrenome)),', '))
        INTO v_antes
        FROM public.tarefa_responsaveis r JOIN public.pessoas g ON g.id=r.pessoa_id
        WHERE r.tarefa_id=v_tarefa AND r.empresa_id=v_empresa;
    END IF;

    INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
    VALUES(v_empresa,v_usuario,'mcp_tarefa_edicao','pending_review','tarefa',v_key,
      jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
        'consent_id',v_exigido.consent_id,'grant_habilitado_em',v_exigido.habilitado_em,'pedido',v_pedido),
      jsonb_build_object('acao',v_acao,'tarefa_id',v_tarefa,'projeto_id',v_projeto,
        'projeto',v_projeto_nome,'antes',v_antes,'depois',v_depois))
    ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING * INTO v_run;
    IF NOT FOUND THEN
      SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
        AND agent_type='mcp_tarefa_edicao' AND idempotency_key=v_key;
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
REVOKE ALL ON FUNCTION public.mcp_tarefa_edicao_preparar(jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefa_edicao_preparar(jsonb,uuid) TO service_role;

CREATE FUNCTION public.mcp_tarefa_edicao_confirmar(p_run_id uuid,p_usuario uuid,p_client_id uuid,p_session_id uuid,p_aprovar boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_run public.agent_runs%ROWTYPE;
  v_exigido record;
  v_t public.tarefas%ROWTYPE;
  v_antes jsonb;
  v_depois jsonb;
  v_pessoa uuid;
BEGIN
  IF p_run_id IS NULL OR p_usuario IS NULL OR p_client_id IS NULL OR p_session_id IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('mcp-conversa:'||p_usuario::text,0));
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND created_by=p_usuario
    AND agent_type='mcp_tarefa_edicao' AND input->>'client_id'=p_client_id::text
    AND input->>'session_id'=p_session_id::text FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF v_run.status='executed' THEN RETURN jsonb_build_object('status','executed'); END IF;
  IF NOT COALESCE(p_aprovar,false) THEN
    IF v_run.status='pending_review' THEN
      UPDATE public.agent_runs SET status='rejected',reviewed_by=p_usuario,reviewed_at=now() WHERE id=v_run.id;
      INSERT INTO public.agent_actions(run_id,tool_name,args,result)
        VALUES(v_run.id,'mcp_tarefa_edicao','{}',jsonb_build_object('status','rejected','via','conversa'));
    END IF;
    RETURN jsonb_build_object('status','rejected');
  END IF;
  IF v_run.status<>'pending_review' OR v_run.created_at < now()-interval '15 minutes'
  THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  IF 1 + seguranca.mcp_conversa_usadas(p_usuario) > 5 THEN RETURN jsonb_build_object('status','limite'); END IF;
  SELECT * INTO v_exigido FROM seguranca.mcp_tarefa_exigir(v_run.empresa_id,p_usuario,p_client_id,p_session_id);
  IF v_run.input->>'consent_id' IS DISTINCT FROM v_exigido.consent_id::text
    OR (v_run.input->>'grant_habilitado_em')::timestamptz IS DISTINCT FROM v_exigido.habilitado_em
  THEN RAISE EXCEPTION 'Permissão revogada' USING ERRCODE='42501'; END IF;
  -- Gatilhos (número, avisos ao responsável) usam quem está autenticado: o dono do pedido.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',p_usuario,'session_id',p_session_id,
    'client_id',p_client_id,'role','authenticated')::text,true);

  v_antes:=v_run.result->'antes';
  v_depois:=v_run.result->'depois';
  v_pessoa:=(v_depois->>'responsavel_id')::uuid;
  PERFORM 1 FROM public.projetos p WHERE p.id=(v_run.result->>'projeto_id')::uuid
    AND p.empresa_id=v_run.empresa_id AND p.deleted_at IS NULL
    AND p.status IN ('Planejamento','Em andamento','Execução','Revisão') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Projeto mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;
  IF v_pessoa IS NOT NULL THEN
    PERFORM 1 FROM public.pessoas g WHERE g.id=v_pessoa AND g.empresa_id=v_run.empresa_id
      AND g.deleted_at IS NULL AND g.data_demissao IS NULL FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Responsável mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;
  END IF;

  IF v_run.result->>'acao'='criar' THEN
    INSERT INTO public.tarefas(empresa_id,projeto_id,titulo,prazo,responsavel_id,created_by)
    VALUES(v_run.empresa_id,(v_run.result->>'projeto_id')::uuid,v_depois->>'titulo',
      (v_depois->>'prazo')::date,v_pessoa,p_usuario)
    RETURNING * INTO v_t;
  ELSE
    SELECT * INTO v_t FROM public.tarefas WHERE id=(v_run.result->>'tarefa_id')::uuid
      AND empresa_id=v_run.empresa_id AND projeto_id=(v_run.result->>'projeto_id')::uuid FOR UPDATE;
    IF NOT FOUND OR v_t.updated_at IS DISTINCT FROM (v_antes->>'updated_at')::timestamptz
    THEN RAISE EXCEPTION 'Tarefa mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;
    UPDATE public.tarefas SET
        titulo=CASE WHEN v_depois ? 'titulo' THEN v_depois->>'titulo' ELSE titulo END,
        prazo=CASE WHEN v_depois ? 'prazo' THEN (v_depois->>'prazo')::date ELSE prazo END
      WHERE id=v_t.id RETURNING * INTO v_t;
    IF v_depois ? 'responsavel_id' THEN
      DELETE FROM public.tarefa_responsaveis WHERE tarefa_id=v_t.id AND empresa_id=v_run.empresa_id;
      UPDATE public.tarefas SET responsavel_id=v_pessoa WHERE id=v_t.id RETURNING * INTO v_t;
    END IF;
  END IF;

  UPDATE public.agent_runs SET status='executed',reviewed_by=p_usuario,reviewed_at=now(),
      result=v_run.result || jsonb_build_object('tarefa_id',v_t.id,'titulo',v_t.titulo,
        'updated_at',v_t.updated_at,'via','conversa')
    WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_tarefa_edicao',v_run.result,jsonb_build_object('status','executed','via','conversa','tarefa_id',v_t.id));
  RETURN jsonb_build_object('status','executed','tarefa_id',v_t.id);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefa_edicao_confirmar(uuid,uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefa_edicao_confirmar(uuid,uuid,uuid,uuid,boolean) TO service_role;

-- Desfazer é humano, na Pilar, e só vale se ninguém mexeu na tarefa depois.
CREATE FUNCTION public.mcp_tarefa_edicao_desfazer(p_run_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_usuario uuid:=auth.uid(); v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE; v_t public.tarefas%ROWTYPE; v_antes jsonb;
BEGIN
  IF v_usuario IS NULL OR p_run_id IS NULL OR seguranca.eh_app_externo()
    OR NOT seguranca.mcp_sessao_ativa(NULL)
    OR NOT COALESCE(seguranca.mcp_projetos_pode_preparar(v_empresa),false)
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_tarefa_edicao' AND status='executed' FOR UPDATE;
  IF NOT FOUND OR v_run.result ? 'desfeito_em'
  THEN RAISE EXCEPTION 'Nada a desfazer' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_t FROM public.tarefas WHERE id=(v_run.result->>'tarefa_id')::uuid AND empresa_id=v_empresa FOR UPDATE;
  IF NOT FOUND OR v_t.updated_at IS DISTINCT FROM (v_run.result->>'updated_at')::timestamptz
  THEN RAISE EXCEPTION 'Essa tarefa já mudou' USING ERRCODE='40001'; END IF;
  v_antes:=v_run.result->'antes';
  IF v_run.result->>'acao'='criar' THEN
    DELETE FROM public.tarefas WHERE id=v_t.id;
  ELSE
    DELETE FROM public.tarefa_responsaveis WHERE tarefa_id=v_t.id AND empresa_id=v_empresa;
    UPDATE public.tarefas SET titulo=v_antes->>'titulo', prazo=(v_antes->>'prazo')::date,
        responsavel_id=(v_antes->>'responsavel_id')::uuid
      WHERE id=v_t.id;
    INSERT INTO public.tarefa_responsaveis(tarefa_id,pessoa_id,empresa_id)
      SELECT v_t.id,g.id,v_empresa FROM public.pessoas g
        WHERE g.empresa_id=v_empresa AND g.id IN (SELECT x::uuid FROM jsonb_array_elements_text(v_antes->'responsaveis') x)
      ON CONFLICT (tarefa_id,pessoa_id) DO NOTHING;
  END IF;
  UPDATE public.agent_runs SET result=v_run.result||jsonb_build_object('desfeito_em',now()) WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_tarefa_edicao_desfazer','{}',jsonb_build_object('tarefa_id',v_t.id));
  RETURN jsonb_build_object('status','desfeito','quantidade',1);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_tarefa_edicao_desfazer(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_tarefa_edicao_desfazer(uuid) TO authenticated;

-- O novo tipo conta no limite da conversa e segue fechado para escrita direta, como os outros.
CREATE OR REPLACE FUNCTION seguranca.mcp_conversa_usadas(p_usuario uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT COALESCE(sum(CASE WHEN jsonb_typeof(r.result->'itens')='array'
      THEN jsonb_array_length(r.result->'itens') ELSE 1 END),0)::integer
  FROM public.agent_runs r
  WHERE r.created_by=p_usuario AND r.status='executed' AND r.result->>'via'='conversa'
    AND r.agent_type IN ('mcp_tarefa_status','mcp_projeto_status','mcp_tarefa_edicao')
    AND r.reviewed_at > now() - interval '5 minutes';
$$;

CREATE POLICY mcp_tarefa_edicao_runs_select ON public.agent_runs AS RESTRICTIVE FOR SELECT TO authenticated
  USING(agent_type<>'mcp_tarefa_edicao' OR
    (created_by=(SELECT auth.uid()) AND NOT (SELECT seguranca.eh_app_externo())
      AND (SELECT public.user_has_feature('projetos','editor'))));
CREATE POLICY mcp_tarefa_edicao_runs_insert ON public.agent_runs AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK(agent_type<>'mcp_tarefa_edicao');
CREATE POLICY mcp_tarefa_edicao_runs_update ON public.agent_runs AS RESTRICTIVE FOR UPDATE TO authenticated
  USING(agent_type<>'mcp_tarefa_edicao') WITH CHECK(agent_type<>'mcp_tarefa_edicao');
CREATE POLICY mcp_tarefa_edicao_runs_delete ON public.agent_runs AS RESTRICTIVE FOR DELETE TO authenticated
  USING(agent_type<>'mcp_tarefa_edicao');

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
      AND r.agent_type IN ('mcp_lancamento_financeiro', 'mcp_projeto_status', 'mcp_tarefa_status', 'mcp_tarefa_edicao')
  );
END;
$$;
