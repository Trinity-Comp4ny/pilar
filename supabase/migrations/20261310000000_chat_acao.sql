-- Chat igual ao conector: o chat grava pelo mesmo mecanismo dos cadastros do MCP (mcp_acao_*).
-- O que muda por canal é só quem pode pedir. No chat é a própria pessoa, sem app nem consentimento.
-- O pedido nasce como 'mcp_acao' de propósito: o mesmo RLS, o mesmo limite e o mesmo desfazer.

-- Validação do formato, igual para os dois canais.
CREATE FUNCTION public.mcp_acao_validar(p_acao text,p_id uuid,p_dados jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE v_def jsonb:=public.mcp_acao_def(p_acao);
BEGIN
  IF v_def IS NULL
    OR p_dados IS NULL OR jsonb_typeof(p_dados)<>'object' OR p_dados='{}'::jsonb OR length(p_dados::text)>8000
    OR (v_def->>'op'='criar') <> (p_id IS NULL)
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_dados) k WHERE NOT (v_def->'colunas') ? k)
    OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(COALESCE(v_def->'obrigatorias','[]')) o
       WHERE NULLIF(btrim(p_dados->>o),'') IS NULL)
    -- Colunas de texto livre no banco, com lista fechada na tela.
    OR (v_def->>'tabela'='projeto_disciplinas' AND (
      (p_dados ? 'status' AND COALESCE(p_dados->>'status','') NOT IN ('Não Iniciado','Em Andamento','Concluído'))
      OR (p_dados->>'prioridade' IS NOT NULL AND p_dados->>'prioridade' NOT IN ('Alta','Media','Baixa'))))
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_validar(text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_validar(text,uuid,jsonb) TO service_role;

-- Referências, estado anterior e ensaio. Quem chama já abriu o acesso.
CREATE FUNCTION public.mcp_acao_ensaiar(p_acao text,p_id uuid,p_dados jsonb,p_empresa uuid,p_usuario uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_def jsonb:=public.mcp_acao_def(p_acao);
  v_cols text[];
  v_ref record;
  v_nomes jsonb:='{}';
  v_linha jsonb;
  v_antes jsonb;
  v_titulo text;
BEGIN
  SELECT array_agg(k) INTO v_cols FROM jsonb_object_keys(p_dados) k;

  -- Toda referência precisa ser do mesmo escritório e visível para o usuário.
  FOR v_ref IN SELECT d.key AS coluna, d.value AS id, m.tabela FROM jsonb_each_text(p_dados) d
    JOIN (VALUES ('cliente_id','clientes'),('lead_id','leads'),('projeto_id','projetos'),('obra_id','obras'),
      ('obra_material_id','obra_material'),('rdo_id','obra_rdo'),('proposta_id','propostas'),
      ('disciplina_id','projeto_disciplinas')) AS m(coluna,tabela) ON m.coluna=d.key
    WHERE d.value IS NOT NULL
  LOOP
    v_linha:=public.mcp_acao_ler(v_ref.tabela,v_ref.id::uuid,ARRAY['id'],p_empresa);
    IF v_linha IS NULL THEN RAISE EXCEPTION 'Registro relacionado indisponível' USING ERRCODE='22023'; END IF;
    v_nomes:=v_nomes||jsonb_build_object(v_ref.coluna,v_linha->>'rotulo');
  END LOOP;
  IF p_dados ? 'obra_material_id' AND public.mcp_acao_ler('obra_material',(p_dados->>'obra_material_id')::uuid,
       ARRAY['obra_id'],p_empresa)->>'obra_id' IS DISTINCT FROM p_dados->>'obra_id'
  THEN RAISE EXCEPTION 'Material de outra obra' USING ERRCODE='22023'; END IF;

  IF p_id IS NOT NULL THEN
    v_linha:=public.mcp_acao_ler(v_def->>'tabela',p_id,v_cols,p_empresa);
    IF v_linha IS NULL THEN RAISE EXCEPTION 'Registro indisponível' USING ERRCODE='22023'; END IF;
    v_titulo:=v_linha->>'rotulo';
    v_antes:=v_linha-'rotulo';
  END IF;

  -- Ensaio: grava e desfaz na hora, para o erro aparecer antes de o usuário confirmar.
  BEGIN
    PERFORM public.mcp_acao_gravar(p_acao,p_id,p_dados,p_empresa,p_usuario);
    RAISE EXCEPTION USING ERRCODE='P0099';
  EXCEPTION WHEN SQLSTATE 'P0099' THEN NULL;
  END;

  RETURN jsonb_build_object('acao',p_acao,'dominio',v_def->>'dominio','registro_id',p_id,
    'titulo',COALESCE(v_titulo,p_dados->>'nome',p_dados->>'titulo',p_dados->>'descricao',p_dados->>'texto',p_dados->>'data',p_dados->>'tipo'),
    'antes',v_antes,'depois',p_dados,'nomes',v_nomes);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_ensaiar(text,uuid,jsonb,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_ensaiar(text,uuid,jsonb,uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_acao_preparar(p_acao text,p_id uuid,p_dados jsonb,p_quem jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_empresa uuid:=(p_quem->>'empresa_id')::uuid;
  v_usuario uuid:=(p_quem->>'usuario_id')::uuid;
  v_client uuid:=(p_quem->>'client_id')::uuid;
  v_chave uuid:=(p_quem->>'chave_requisicao')::uuid;
  v_exigido jsonb;
BEGIN
  IF v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_chave IS NULL OR p_session_id IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM public.mcp_acao_validar(p_acao,p_id,p_dados);
  v_exigido:=public.mcp_acao_abrir(v_empresa,v_usuario,v_client,p_session_id,public.mcp_acao_def(p_acao)->>'dominio');
  RETURN public.mcp_acao_registrar(v_empresa,v_usuario,
    'mcp-acao:'||v_usuario::text||':'||v_client::text||':'||v_chave::text,
    jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
      'consent_id',v_exigido->>'consent_id','grant_habilitado_em',v_exigido->>'habilitado_em',
      'pedido',jsonb_build_object('acao',p_acao,'id',p_id,'dados',p_dados)),
    public.mcp_acao_ensaiar(p_acao,p_id,p_dados,v_empresa,v_usuario));
END;
$$;

-- As exigências do chat: as mesmas do conector, menos app, consentimento e permissão por app.
CREATE FUNCTION public.chat_acao_abrir(p_empresa uuid,p_usuario uuid,p_dominio text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_modulo text:=seguranca.mcp_acao_modulo(p_dominio);
BEGIN
  -- Gatilhos e user_has_feature leem quem está autenticado: o dono do pedido.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',p_usuario,'role','authenticated')::text,true);
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=p_usuario AND p.empresa_id=p_empresa AND p.desativado_em IS NULL
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
      AND (v_modulo=ANY(public._universal_features()) OR e.features->v_modulo='true'::jsonb OR p.role='ultra_admin')
    FOR SHARE OF p,e;
  IF NOT FOUND OR NOT public.user_has_feature(v_modulo,'editor')
    OR EXISTS(SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=p_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Sem acesso' USING ERRCODE='42501'; END IF;
  IF public.empresa_assinatura_suspensa(p_empresa) THEN RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE='42501'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.chat_acao_abrir(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_acao_abrir(uuid,uuid,text) TO service_role;

CREATE FUNCTION public.chat_acao_preparar(p_acao text,p_id uuid,p_dados jsonb,p_quem jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_empresa uuid:=(p_quem->>'empresa_id')::uuid;
  v_usuario uuid:=(p_quem->>'usuario_id')::uuid;
  v_chave uuid:=(p_quem->>'chave_requisicao')::uuid;
BEGIN
  IF v_empresa IS NULL OR v_usuario IS NULL OR v_chave IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM public.mcp_acao_validar(p_acao,p_id,p_dados);
  PERFORM public.chat_acao_abrir(v_empresa,v_usuario,public.mcp_acao_def(p_acao)->>'dominio');
  RETURN public.mcp_acao_registrar(v_empresa,v_usuario,'chat-acao:'||v_usuario::text||':'||v_chave::text,
    jsonb_build_object('origem','chat','pedido',jsonb_build_object('acao',p_acao,'id',p_id,'dados',p_dados)),
    public.mcp_acao_ensaiar(p_acao,p_id,p_dados,v_empresa,v_usuario));
END;
$$;
REVOKE ALL ON FUNCTION public.chat_acao_preparar(text,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_acao_preparar(text,uuid,jsonb,jsonb) TO service_role;

CREATE FUNCTION public.chat_acao_travar(p_run_id uuid,p_usuario uuid,p_aprovar boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_run public.agent_runs%ROWTYPE;
BEGIN
  IF p_run_id IS NULL OR p_usuario IS NULL THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('mcp-conversa:'||p_usuario::text,0));
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND created_by=p_usuario
    AND agent_type='mcp_acao' AND input->>'origem'='chat' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF v_run.status='executed' THEN RETURN jsonb_build_object('status','executed'); END IF;
  IF NOT COALESCE(p_aprovar,false) THEN
    IF v_run.status='pending_review' THEN
      UPDATE public.agent_runs SET status='rejected',reviewed_by=p_usuario,reviewed_at=now() WHERE id=v_run.id;
      INSERT INTO public.agent_actions(run_id,tool_name,args,result)
        VALUES(v_run.id,'mcp_acao','{}',jsonb_build_object('status','rejected','via','chat'));
    END IF;
    RETURN jsonb_build_object('status','rejected');
  END IF;
  IF v_run.status<>'pending_review' OR v_run.created_at < now()-interval '15 minutes'
  THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  IF 1 + seguranca.mcp_conversa_usadas(p_usuario) > 5 THEN RETURN jsonb_build_object('status','limite'); END IF;
  PERFORM public.chat_acao_abrir(v_run.empresa_id,p_usuario,v_run.result->>'dominio');
  RETURN jsonb_build_object('status','seguir','empresa_id',v_run.empresa_id,'pedido',v_run.input->'pedido',
    'antes',v_run.result->'antes');
END;
$$;
REVOKE ALL ON FUNCTION public.chat_acao_travar(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_acao_travar(uuid,uuid,boolean) TO service_role;

CREATE FUNCTION public.chat_acao_confirmar(p_run_id uuid,p_usuario uuid,p_aprovar boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_t jsonb; v_pedido jsonb; v_def jsonb; v_empresa uuid; v_id uuid; v_cols text[]; v_atual jsonb;
BEGIN
  v_t:=public.chat_acao_travar(p_run_id,p_usuario,p_aprovar);
  IF v_t->>'status'<>'seguir' THEN RETURN v_t; END IF;
  v_pedido:=v_t->'pedido';
  v_def:=public.mcp_acao_def(v_pedido->>'acao');
  v_empresa:=(v_t->>'empresa_id')::uuid;
  v_id:=(v_pedido->>'id')::uuid;
  SELECT array_agg(k) INTO v_cols FROM jsonb_object_keys(v_pedido->'dados') k;
  IF v_id IS NOT NULL THEN
    v_atual:=public.mcp_acao_ler(v_def->>'tabela',v_id,v_cols,v_empresa)-'rotulo';
    IF v_atual IS DISTINCT FROM v_t->'antes' THEN
      RAISE EXCEPTION 'O registro mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;
  END IF;
  v_id:=public.mcp_acao_gravar(v_pedido->>'acao',v_id,v_pedido->'dados',v_empresa,p_usuario);
  PERFORM public.mcp_acao_concluir(p_run_id,p_usuario,v_id,
    public.mcp_acao_ler(v_def->>'tabela',v_id,v_cols,v_empresa)-'rotulo');
  RETURN jsonb_build_object('status','executed','registro_id',v_id);
END;
$$;
REVOKE ALL ON FUNCTION public.chat_acao_confirmar(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_acao_confirmar(uuid,uuid,boolean) TO service_role;
