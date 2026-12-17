-- SPEC 151: revisão humana de um pedido imutável. O MCP nunca chama esta RPC:
-- sessão externa é recusada mesmo sem a trava do PostgREST. Nenhuma baixa ou
-- pagamento; somente receita/despesa pendente, em uma única transação.
CREATE FUNCTION public.mcp_financeiro_revisar(p_run_id uuid, p_aprovar boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_usuario uuid := auth.uid();
  v_empresa uuid := public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE;
  v_tipo text;
  v_descricao text;
  v_centavos numeric;
  v_data date;
  v_projeto uuid;
  v_id uuid;
  v_result jsonb;
BEGIN
  IF v_usuario IS NULL OR p_run_id IS NULL OR p_aprovar IS NULL
     OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL)
     OR NOT COALESCE(public.can_view_financeiro(), false)
     OR NOT COALESCE(seguranca.mcp_financeiro_pode_preparar(v_empresa), false) THEN
    RAISE EXCEPTION 'Sem autorização para revisar solicitações financeiras' USING ERRCODE = '42501';
  END IF;

  -- Escopo antes do lock: não lemos ou bloqueamos pedido de outro autor/tenant.
  SELECT * INTO v_run FROM public.agent_runs
  WHERE id = p_run_id AND empresa_id = v_empresa AND created_by = v_usuario
    AND agent_type = 'mcp_lancamento_financeiro'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE = '42501';
  END IF;
  -- Retry de uma mesma decisão é idempotente; nunca reabre estado terminal.
  IF p_aprovar AND v_run.status = 'executed' AND v_run.entity_id IS NOT NULL THEN
    RETURN jsonb_build_object('status','executed','entity_id',v_run.entity_id,'entity_type',v_run.entity_type);
  END IF;
  IF NOT p_aprovar AND v_run.status = 'rejected' THEN
    RETURN jsonb_build_object('status','rejected');
  END IF;
  IF v_run.status <> 'pending_review' THEN
    RAISE EXCEPTION 'Solicitação não está aguardando revisão';
  END IF;

  IF NOT p_aprovar THEN
    UPDATE public.agent_runs SET status = 'rejected', reviewed_by = v_usuario, reviewed_at = now()
    WHERE id = v_run.id;
    INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES (v_run.id,'mcp_financeiro_revisao',jsonb_build_object('usuario_id',v_usuario),jsonb_build_object('status','rejected'));
    RETURN jsonb_build_object('status','rejected');
  END IF;

  -- Revalidar autorização do app: não materializar um pedido de conexão revogada.
  IF v_run.input->>'origem' IS DISTINCT FROM 'mcp'
     OR COALESCE(v_run.input->>'client_id','') !~ '^[0-9a-fA-F-]{36}$'
     OR NOT public.mcp_financeiro_permissao((v_run.input->>'client_id')::uuid) THEN
    RAISE EXCEPTION 'Permissão do aplicativo não está ativa' USING ERRCODE = '42501';
  END IF;

  v_result := v_run.result;
  IF jsonb_typeof(v_result) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Dados da solicitação inválidos';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(v_result) k
             WHERE k NOT IN ('tipo','descricao','valor_centavos','data_vencimento','projeto_id')) THEN
    RAISE EXCEPTION 'Campos não permitidos na solicitação';
  END IF;
  v_tipo := v_result->>'tipo';
  v_descricao := btrim(v_result->>'descricao');
  IF v_tipo IS NULL OR v_tipo NOT IN ('receita','despesa') OR v_run.entity_type IS DISTINCT FROM v_tipo
     OR jsonb_typeof(v_result->'descricao') IS DISTINCT FROM 'string'
     OR v_descricao IS NULL OR char_length(v_descricao) NOT BETWEEN 1 AND 200
     OR jsonb_typeof(v_result->'valor_centavos') IS DISTINCT FROM 'number'
     OR COALESCE(v_result->>'valor_centavos','') !~ '^[1-9][0-9]{0,11}$'
     OR jsonb_typeof(v_result->'data_vencimento') IS DISTINCT FROM 'string'
     OR COALESCE(v_result->>'data_vencimento','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'Dados da solicitação inválidos';
  END IF;
  v_centavos := (v_result->>'valor_centavos')::numeric;
  v_data := (v_result->>'data_vencimento')::date;
  IF v_centavos > 100000000000 OR v_data NOT BETWEEN DATE '2000-01-01' AND DATE '2100-12-31' THEN
    RAISE EXCEPTION 'Valor ou vencimento inválido';
  END IF;

  IF v_result ? 'projeto_id' THEN
    IF jsonb_typeof(v_result->'projeto_id') IS DISTINCT FROM 'string'
       OR NOT public.user_has_feature('projetos','viewer') THEN
      RAISE EXCEPTION 'Projeto indisponível';
    END IF;
    v_projeto := (v_result->>'projeto_id')::uuid;
    PERFORM 1 FROM public.projetos p
    WHERE p.id = v_projeto AND p.empresa_id = v_empresa AND p.deleted_at IS NULL
    FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Projeto indisponível'; END IF;
    -- Não deduzir cliente/conta/categoria: só materializamos campos revisados.
  END IF;

  -- Serializa aprovações MCP do mesmo escritório, inclusive pedidos com
  -- chaves de idempotência diferentes. Duplicidade exata é bloqueada para
  -- revisão manual, sem apagar dados ou fazer conciliação automática.
  PERFORM pg_advisory_xact_lock(hashtextextended('mcp-financeiro-revisao:' || v_empresa::text, 0));
  -- A revogação granular/OAuth concorre com a aprovação pelo mesmo lock.
  PERFORM 1 FROM auth.oauth_consents c
  WHERE c.user_id=v_usuario AND c.client_id=(v_run.input->>'client_id')::uuid AND c.revoked_at IS NULL
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão do aplicativo não está ativa' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM seguranca.mcp_financeiro_grants g
  WHERE g.empresa_id=v_empresa AND g.usuario_id=v_usuario
    AND g.client_id=(v_run.input->>'client_id')::uuid
    AND g.consent_id::text=v_run.input->>'consent_id'
    AND g.habilitado_em=(v_run.input->>'grant_habilitado_em')::timestamptz
    AND g.revogado_em IS NULL
  FOR SHARE;
  IF NOT FOUND OR NOT COALESCE(seguranca.mcp_financeiro_pode_preparar(v_empresa),false)
     OR NOT public.mcp_financeiro_permissao((v_run.input->>'client_id')::uuid) THEN
    RAISE EXCEPTION 'Sem autorização para revisar solicitações financeiras' USING ERRCODE = '42501';
  END IF;
  -- A sessão que originou o pedido também precisa continuar vinculada
  -- ao consentimento atual; uma reconexão não autoriza rascunhos antigos.
  PERFORM 1 FROM auth.sessions s
  WHERE s.id::text=v_run.input->>'session_id' AND s.user_id=v_usuario
    AND s.oauth_client_id=(v_run.input->>'client_id')::uuid
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão de origem indisponível' USING ERRCODE = '42501'; END IF;
  IF v_tipo = 'receita' THEN
    IF EXISTS (SELECT 1 FROM public.receitas r WHERE r.empresa_id = v_empresa
      AND r.deleted_at IS NULL AND lower(btrim(r.descricao)) = lower(v_descricao)
      AND r.valor = v_centavos / 100 AND r.data_vencimento = v_data
      AND r.projeto_id IS NOT DISTINCT FROM v_projeto) THEN
      RAISE EXCEPTION 'Possível lançamento duplicado. Confira no Financeiro.';
    END IF;
    INSERT INTO public.receitas(empresa_id,descricao,valor,status,data_vencimento,projeto_id,created_by)
    VALUES (v_empresa,v_descricao,v_centavos/100,'Pendente',v_data,v_projeto,v_usuario)
    RETURNING id INTO v_id;
  ELSE
    IF EXISTS (SELECT 1 FROM public.despesas d WHERE d.empresa_id = v_empresa
      AND d.deleted_at IS NULL AND lower(btrim(d.descricao)) = lower(v_descricao)
      AND d.valor = v_centavos / 100 AND d.data_vencimento = v_data
      AND d.projeto_id IS NOT DISTINCT FROM v_projeto) THEN
      RAISE EXCEPTION 'Possível lançamento duplicado. Confira no Financeiro.';
    END IF;
    INSERT INTO public.despesas(empresa_id,descricao,valor,status,data_vencimento,projeto_id,created_by,is_fatura_payment)
    VALUES (v_empresa,v_descricao,v_centavos/100,'Pendente',v_data,v_projeto,v_usuario,false)
    RETURNING id INTO v_id;
  END IF;

  UPDATE public.agent_runs SET status='executed', entity_id=v_id, reviewed_by=v_usuario, reviewed_at=now()
  WHERE id=v_run.id;
  v_result := jsonb_build_object('status','executed','entity_id',v_id,'entity_type',v_tipo);
  -- Auditoria obrigatória (se falhar, toda a criação é revertida).
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
  VALUES (v_run.id,'mcp_financeiro_revisao',jsonb_build_object('usuario_id',v_usuario),v_result);
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_financeiro_revisar(uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mcp_financeiro_revisar(uuid, boolean) TO authenticated;
