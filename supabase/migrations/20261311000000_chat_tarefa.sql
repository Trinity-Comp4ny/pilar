-- Criar e editar tarefa pelo chat, com a montagem e a gravação do conector MCP num lugar só.

CREATE FUNCTION seguranca.tarefa_edicao_montar(p_empresa uuid,p_rascunho jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid := p_empresa;
  v_tarefa uuid := (p_rascunho->>'tarefa_id')::uuid;
  v_projeto uuid := (p_rascunho->>'projeto_id')::uuid;
  v_titulo text := btrim(p_rascunho->>'titulo');
  v_nome text := lower(btrim(p_rascunho->>'responsavel'));
  v_t public.tarefas%ROWTYPE;
  v_projeto_nome text;
  v_antes jsonb;
  v_depois jsonb := '{}';
  v_pessoa uuid;
  v_opcoes jsonb;
BEGIN
  IF (v_tarefa IS NULL) = (v_projeto IS NULL)
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_rascunho) k WHERE k NOT IN
       ('tarefa_id','projeto_id','titulo','prazo','responsavel'))
    OR (p_rascunho ? 'titulo' AND (v_titulo IS NULL OR char_length(v_titulo) NOT BETWEEN 1 AND 200))
    OR (v_tarefa IS NULL AND NOT p_rascunho ? 'titulo')
    OR (v_tarefa IS NOT NULL AND NOT p_rascunho ?| ARRAY['titulo','prazo','responsavel'])
    OR (p_rascunho->>'responsavel' IS NOT NULL AND v_nome='')
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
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
  RETURN jsonb_build_object('acao',CASE WHEN v_tarefa IS NULL THEN 'criar' ELSE 'editar' END,
    'tarefa_id',v_tarefa,'projeto_id',v_projeto,'projeto',v_projeto_nome,'antes',v_antes,'depois',v_depois);
END;
$$;
REVOKE ALL ON FUNCTION seguranca.tarefa_edicao_montar(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Quem chama já conferiu dono, prazo, limite e acesso, e marcou o autor em request.jwt.claims.
CREATE FUNCTION seguranca.tarefa_edicao_aplicar(p_run_id uuid,p_usuario uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_run public.agent_runs%ROWTYPE;
  v_t public.tarefas%ROWTYPE;
  v_antes jsonb;
  v_depois jsonb;
  v_pessoa uuid;
BEGIN
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND created_by=p_usuario
    AND agent_type='mcp_tarefa_edicao' AND status='pending_review' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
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
  RETURN v_t.id;
END;
$$;
REVOKE ALL ON FUNCTION seguranca.tarefa_edicao_aplicar(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.mcp_tarefa_edicao_preparar(p_rascunho jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid := (p_rascunho->>'empresa_id')::uuid;
  v_usuario uuid := (p_rascunho->>'usuario_id')::uuid;
  v_client uuid := (p_rascunho->>'client_id')::uuid;
  v_chave uuid := (p_rascunho->>'chave_requisicao')::uuid;
  v_pedido jsonb := p_rascunho - ARRAY['empresa_id','usuario_id','client_id','chave_requisicao'];
  v_exigido record;
  v_montado jsonb;
  v_run public.agent_runs%ROWTYPE;
  v_key text;
BEGIN
  IF p_rascunho IS NULL OR jsonb_typeof(p_rascunho)<>'object' OR p_session_id IS NULL
    OR v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_chave IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_exigido FROM seguranca.mcp_tarefa_exigir(v_empresa,v_usuario,v_client,p_session_id);

  v_key:='mcp-tarefa-edicao:'||v_usuario::text||':'||v_client::text||':'||v_chave::text;
  SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=v_empresa AND created_by=v_usuario
    AND agent_type='mcp_tarefa_edicao' AND idempotency_key=v_key;
  IF NOT FOUND THEN
    v_montado:=seguranca.tarefa_edicao_montar(v_empresa,v_pedido);
    IF v_montado->>'status'='responsavel_indefinido' THEN RETURN v_montado; END IF;

    INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
    VALUES(v_empresa,v_usuario,'mcp_tarefa_edicao','pending_review','tarefa',v_key,
      jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
        'consent_id',v_exigido.consent_id,'grant_habilitado_em',v_exigido.habilitado_em,'pedido',v_pedido),
      v_montado)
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

CREATE OR REPLACE FUNCTION public.mcp_tarefa_edicao_confirmar(p_run_id uuid,p_usuario uuid,p_client_id uuid,p_session_id uuid,p_aprovar boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_run public.agent_runs%ROWTYPE;
  v_exigido record;
  v_tarefa uuid;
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

  v_tarefa:=seguranca.tarefa_edicao_aplicar(v_run.id,p_usuario);
  RETURN jsonb_build_object('status','executed','tarefa_id',v_tarefa);
END;
$$;

-- O chat da Pilar: mesma montagem e mesma gravação do conector. No lugar de consentimento e sessão
-- do app externo, valem as exigências da gestão sobre a pessoa logada.
CREATE FUNCTION seguranca.chat_tarefa_abrir(p_empresa uuid,p_usuario uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',p_usuario,'role','authenticated')::text,true);
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=p_usuario AND p.empresa_id=p_empresa AND p.desativado_em IS NULL
      AND p.role IN ('admin','owner','ultra_admin') AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
      AND ('projetos'=ANY(public._universal_features()) OR e.features->'projetos'='true'::jsonb OR p.role='ultra_admin')
    FOR SHARE OF p,e;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=p_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
    OR public.empresa_assinatura_suspensa(p_empresa)
  THEN RAISE EXCEPTION 'Permissão da gestão indisponível' USING ERRCODE='42501'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION seguranca.chat_tarefa_abrir(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.chat_tarefa_preparar(p_rascunho jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid := (p_rascunho->>'empresa_id')::uuid;
  v_usuario uuid := (p_rascunho->>'usuario_id')::uuid;
  v_chave uuid := (p_rascunho->>'chave_requisicao')::uuid;
  v_pedido jsonb := p_rascunho - ARRAY['empresa_id','usuario_id','chave_requisicao'];
  v_montado jsonb;
  v_run public.agent_runs%ROWTYPE;
BEGIN
  IF v_empresa IS NULL OR v_usuario IS NULL OR v_chave IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM seguranca.chat_tarefa_abrir(v_empresa,v_usuario);
  v_montado:=seguranca.tarefa_edicao_montar(v_empresa,v_pedido);
  IF v_montado->>'status'='responsavel_indefinido' THEN RETURN v_montado; END IF;
  INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
  VALUES(v_empresa,v_usuario,'mcp_tarefa_edicao','pending_review','tarefa',
    'chat-tarefa:'||v_usuario::text||':'||v_chave::text,
    jsonb_build_object('origem','chat','pedido',v_pedido),v_montado)
  RETURNING * INTO v_run;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status,'mudanca',v_run.result);
END;
$$;
REVOKE ALL ON FUNCTION public.chat_tarefa_preparar(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_tarefa_preparar(jsonb) TO service_role;

CREATE FUNCTION public.chat_tarefa_confirmar(p_run_id uuid,p_usuario uuid,p_aprovar boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_run public.agent_runs%ROWTYPE;
BEGIN
  IF p_run_id IS NULL OR p_usuario IS NULL THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('mcp-conversa:'||p_usuario::text,0));
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND created_by=p_usuario
    AND agent_type='mcp_tarefa_edicao' AND input->>'origem'='chat' FOR UPDATE;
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
  PERFORM seguranca.chat_tarefa_abrir(v_run.empresa_id,p_usuario);
  RETURN jsonb_build_object('status','executed','tarefa_id',seguranca.tarefa_edicao_aplicar(v_run.id,p_usuario));
END;
$$;
REVOKE ALL ON FUNCTION public.chat_tarefa_confirmar(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_tarefa_confirmar(uuid,uuid,boolean) TO service_role;
