-- MCP: cadastrar pessoa e fechar folha. O app prepara; só a pessoa, na Pilar, aplica.
-- CPF e PIS não passam pelo app de IA: preenchem-se na tela.

CREATE FUNCTION public.mcp_operacao_preparar_pessoa(p_dados jsonb,p_quem jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_empresa uuid:=(p_quem->>'empresa_id')::uuid;
  v_usuario uuid:=(p_quem->>'usuario_id')::uuid;
  v_client uuid:=(p_quem->>'client_id')::uuid;
  v_chave uuid:=(p_quem->>'chave_requisicao')::uuid;
  v_nome text:=btrim(COALESCE(p_dados->>'primeiro_nome',''));
  v_sobrenome text:=btrim(COALESCE(p_dados->>'sobrenome',''));
  v_email text:=lower(btrim(COALESCE(p_dados->>'email','')));
  v_salario numeric:=NULLIF(p_dados->>'salario_fixo','')::numeric;
  v_dados jsonb;
  v_exigido jsonb;
BEGIN
  IF v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_chave IS NULL OR p_session_id IS NULL
    OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR length(p_dados::text)>4000
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_dados) k WHERE k NOT IN ('primeiro_nome','sobrenome','email',
      'cargo','telefone','tipo_contrato','salario_fixo','valor_m2','cnpj','razao_social'))
    OR v_nome='' OR v_sobrenome='' OR length(v_nome||v_sobrenome)>300
    OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR COALESCE(v_salario,0)<0 OR COALESCE(NULLIF(p_dados->>'valor_m2','')::numeric,0)<0
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  v_exigido:=public.mcp_acao_abrir(v_empresa,v_usuario,v_client,p_session_id,'pessoas');
  v_dados:=p_dados||jsonb_build_object('primeiro_nome',v_nome,'sobrenome',v_sobrenome,'email',v_email);

  RETURN public.mcp_operacao_registrar(v_empresa,v_usuario,
    'mcp-operacao:'||v_usuario::text||':'||v_client::text||':'||v_chave::text,
    jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
      'grant_habilitado_em',v_exigido->>'habilitado_em',
      'pedido',jsonb_build_object('operacao','criar_pessoa','dados',v_dados)),
    jsonb_strip_nulls(jsonb_build_object('operacao','criar_pessoa','dominio','pessoas',
      'titulo',v_nome||' '||v_sobrenome,'email',v_email,'valor',v_salario,
      'detalhe',NULLIF(concat_ws(' · ',NULLIF(btrim(p_dados->>'cargo'),''),NULLIF(btrim(p_dados->>'tipo_contrato'),'')),''),
      'dados',v_dados)));
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_operacao_preparar_pessoa(jsonb,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_operacao_preparar_pessoa(jsonb,jsonb,uuid) TO service_role;

-- Cria o run que o chat criaria e chama a função do chat.
CREATE FUNCTION seguranca.mcp_operacao_aplicar_pessoa(p_run public.agent_runs)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_chat uuid; v_id uuid; v_dados jsonb:=p_run.result->'dados';
BEGIN
  -- Remuneração só grava quem pode ver a folha.
  IF (v_dados->>'salario_fixo' IS NOT NULL OR v_dados->>'valor_m2' IS NOT NULL) AND NOT public.can_view_folha()
  THEN RAISE EXCEPTION 'Sem permissão para definir remuneração' USING ERRCODE='42501'; END IF;
  INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,input,result)
  VALUES(p_run.empresa_id,p_run.created_by,'criar_pessoa','pending_review',
    jsonb_build_object('origem','mcp','pedido_id',p_run.id),v_dados)
  RETURNING id INTO v_chat;
  PERFORM public.criar_pessoa_agente(v_chat);
  SELECT entity_id INTO v_id FROM public.agent_runs WHERE id=v_chat;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_operacao_aplicar_pessoa(public.agent_runs) FROM PUBLIC,anon,authenticated,service_role;

-- As três abaixo são as da versão anterior, mais a folha e a pessoa. Os grants permanecem.
CREATE OR REPLACE FUNCTION public.mcp_operacao_preparar_financeiro(p_operacao text,p_dados jsonb,p_quem jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_empresa uuid:=(p_quem->>'empresa_id')::uuid;
  v_usuario uuid:=(p_quem->>'usuario_id')::uuid;
  v_client uuid:=(p_quem->>'client_id')::uuid;
  v_chave uuid:=(p_quem->>'chave_requisicao')::uuid;
  v_grant seguranca.mcp_financeiro_grants%ROWTYPE;
  v_consent auth.oauth_consents%ROWTYPE;
  v_id uuid:=NULLIF(p_dados->>'id','')::uuid;
  v_conta uuid;
  v_titulo text;
  v_valor numeric;
  v_detalhe text;
  v_dados jsonb:=p_dados;
  v_data date:=NULLIF(p_dados->>'data','')::date;
  v_quantidade int:=NULLIF(p_dados->>'quantidade','')::int;
BEGIN
  IF p_session_id IS NULL OR v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_chave IS NULL
    OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object'
    OR p_operacao NOT IN ('marcar_recebido','marcar_pago','quitar_parcela','pagar_fatura',
      'criar_conta','criar_cartao','criar_marco','criar_aditivo','fechar_folha')
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;

  SELECT c.* INTO v_consent FROM auth.oauth_consents c
    JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=v_usuario AND c.client_id=v_client AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_financeiro_grants WHERE empresa_id=v_empresa AND usuario_id=v_usuario
    AND client_id=v_client AND consent_id=v_consent.id AND consent_granted_at=v_consent.granted_at
    AND revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.sessions s WHERE s.id=p_session_id AND s.user_id=v_usuario AND s.oauth_client_id=v_client
    AND s.created_at BETWEEN v_consent.granted_at AND v_grant.habilitado_em
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.profiles p WHERE p.id=v_usuario AND p.empresa_id=v_empresa AND p.desativado_em IS NULL
    AND (p.role IN ('admin','owner','ultra_admin') OR p.financeiro_delegado) FOR SHARE;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM public.impersonation_sessions i
      WHERE i.admin_id=v_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Permissão financeira indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.empresas e WHERE e.id=v_empresa AND e.deleted_at IS NULL AND e.leitura_desde IS NULL FOR SHARE;
  IF NOT FOUND OR public.empresa_assinatura_suspensa(v_empresa)
  THEN RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE='42501'; END IF;

  -- Título e valor saem do banco, não do que o app de IA disse.
  IF p_operacao='marcar_recebido' THEN
    SELECT descricao,valor INTO v_titulo,v_valor FROM public.receitas
      WHERE id=v_id AND empresa_id=v_empresa AND deleted_at IS NULL AND status::text IN ('Pendente','Atrasado');
  ELSIF p_operacao='marcar_pago' THEN
    SELECT descricao,valor INTO v_titulo,v_valor FROM public.despesas
      WHERE id=v_id AND empresa_id=v_empresa AND deleted_at IS NULL AND status::text IN ('Pendente','Atrasado')
        AND is_fatura_payment IS NOT TRUE;
  ELSIF p_operacao='quitar_parcela' THEN
    IF v_quantidade<=0 THEN RAISE EXCEPTION 'Quantidade inválida' USING ERRCODE='22023'; END IF;
    SELECT COALESCE(g.descricao,'Parcelamento'),sum(x.valor),
        count(*)||CASE WHEN count(*)=1 THEN ' parcela' ELSE ' parcelas' END
      INTO v_titulo,v_valor,v_detalhe
      FROM public.grupos_parcela g
      CROSS JOIN LATERAL (
        SELECT t.valor FROM (
          SELECT valor,parcela_numero FROM public.receitas WHERE g.tipo_lancamento='receita'
            AND grupo_parcela=g.id AND status::text IN ('Pendente','Atrasado') AND deleted_at IS NULL
          UNION ALL
          SELECT valor,parcela_numero FROM public.despesas WHERE g.tipo_lancamento='despesa'
            AND grupo_parcela=g.id AND status::text IN ('Pendente','Atrasado') AND deleted_at IS NULL
        ) t ORDER BY t.parcela_numero NULLS LAST LIMIT COALESCE(v_quantidade,9999)
      ) x
      WHERE g.id=v_id AND g.empresa_id=v_empresa AND g.deleted_at IS NULL
      GROUP BY g.id,g.descricao;
  ELSIF p_operacao='pagar_fatura' THEN
    SELECT 'Fatura '||lpad(f.mes_referencia::text,2,'0')||'/'||f.ano_referencia,f.valor_total
      INTO v_titulo,v_valor FROM public.faturas f
      WHERE f.id=v_id AND f.empresa_id=v_empresa AND f.deleted_at IS NULL AND f.status::text<>'Paga';
    v_conta:=NULLIF(p_dados->>'conta_id','')::uuid;
    SELECT 'Pela conta '||c.nome INTO v_detalhe FROM public.contas c
      WHERE c.id=v_conta AND c.empresa_id=v_empresa AND c.deleted_at IS NULL;
    IF v_detalhe IS NULL THEN RAISE EXCEPTION 'Conta indisponível' USING ERRCODE='22023'; END IF;
  ELSIF p_operacao='fechar_folha' THEN
    -- Só a competência: nenhum salário sai da Pilar. Os valores aparecem na aprovação.
    IF COALESCE((p_dados->>'mes')::int,0) NOT BETWEEN 1 AND 12 OR COALESCE((p_dados->>'ano')::int,0) NOT BETWEEN 2000 AND 2100
    THEN RAISE EXCEPTION 'Competência inválida' USING ERRCODE='22023'; END IF;
    IF EXISTS(SELECT 1 FROM public.folha_pagamento f WHERE f.empresa_id=v_empresa
      AND f.mes=(p_dados->>'mes')::int AND f.ano=(p_dados->>'ano')::int)
    THEN RAISE EXCEPTION 'Folha já fechada' USING ERRCODE='22023'; END IF;
    v_dados:=jsonb_build_object('mes',(p_dados->>'mes')::int,'ano',(p_dados->>'ano')::int);
    v_titulo:=lpad(p_dados->>'mes',2,'0')||'/'||(p_dados->>'ano');
  ELSE
    v_titulo:=NULLIF(btrim(CASE WHEN p_operacao='criar_aditivo' THEN p_dados->>'descricao' ELSE p_dados->>'nome' END),'');
    IF v_titulo IS NULL OR length(v_titulo)>300 OR length(p_dados::text)>8000
    THEN RAISE EXCEPTION 'Dados inválidos' USING ERRCODE='22023'; END IF;
    IF p_operacao IN ('criar_marco','criar_aditivo') THEN
      SELECT 'Projeto '||p.nome INTO v_detalhe FROM public.projetos p
        WHERE p.id=NULLIF(p_dados->>'projeto_id','')::uuid AND p.empresa_id=v_empresa AND p.deleted_at IS NULL;
      IF v_detalhe IS NULL THEN RAISE EXCEPTION 'Projeto indisponível' USING ERRCODE='22023'; END IF;
    END IF;
    IF p_operacao='criar_conta' THEN
      IF NULLIF(btrim(p_dados->>'banco'),'') IS NULL THEN RAISE EXCEPTION 'Informe o banco' USING ERRCODE='22023'; END IF;
      v_detalhe:=btrim(p_dados->>'banco');
      v_valor:=NULLIF(p_dados->>'saldo_inicial','')::numeric;
    ELSIF p_operacao='criar_cartao' THEN
      v_valor:=NULLIF(p_dados->>'limite','')::numeric;
    ELSIF p_operacao='criar_marco' THEN
      v_valor:=NULLIF(p_dados->>'valor','')::numeric;
      IF v_valor IS NULL OR v_valor<=0 THEN RAISE EXCEPTION 'Marco precisa de valor' USING ERRCODE='22023'; END IF;
    ELSE
      -- Mesma conta da função do chat: custo dos itens com 30% de margem.
      SELECT round(COALESCE(sum(i.custo),0)*1.3,2) INTO v_valor
        FROM jsonb_to_recordset(COALESCE(p_dados->'itens','[]'::jsonb)) AS i(custo numeric);
    END IF;
  END IF;
  IF v_titulo IS NULL THEN RAISE EXCEPTION 'Registro indisponível' USING ERRCODE='22023'; END IF;

  RETURN public.mcp_operacao_registrar(v_empresa,v_usuario,
    'mcp-operacao:'||v_usuario::text||':'||v_client::text||':'||v_chave::text,
    jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,'consent_id',v_consent.id,
      'grant_habilitado_em',v_grant.habilitado_em,
      'pedido',jsonb_build_object('operacao',p_operacao,'dados',v_dados)),
    jsonb_strip_nulls(jsonb_build_object('operacao',p_operacao,'dominio','financeiro','registro_id',v_id,
      'titulo',v_titulo,'valor',v_valor,'detalhe',v_detalhe,'data',v_data,'dados',v_dados)));
END;
$$;

CREATE OR REPLACE FUNCTION seguranca.mcp_operacao_aplicar_financeiro(p_run public.agent_runs)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_operacao text:=p_run.result->>'operacao';
  v_dados jsonb:=p_run.result->'dados';
  v_id uuid:=NULLIF(p_run.result->>'registro_id','')::uuid;
  v_chat uuid;
  v_ok boolean:=true;
BEGIN
  -- Permissão revogada ou refeita depois do pedido não vale mais.
  IF NOT EXISTS(SELECT 1 FROM seguranca.mcp_financeiro_grants g
    JOIN auth.oauth_consents c ON c.id=g.consent_id AND c.revoked_at IS NULL AND c.granted_at=g.consent_granted_at
    WHERE g.empresa_id=p_run.empresa_id AND g.usuario_id=p_run.created_by
      AND g.client_id=(p_run.input->>'client_id')::uuid AND g.revogado_em IS NULL
      AND g.habilitado_em=(p_run.input->>'grant_habilitado_em')::timestamptz)
  THEN RAISE EXCEPTION 'Permissão do aplicativo não está ativa' USING ERRCODE='42501'; END IF;

  -- O registro pode ter sido baixado na tela enquanto o pedido esperava.
  IF v_operacao='marcar_recebido' THEN
    PERFORM 1 FROM public.receitas WHERE id=v_id AND empresa_id=p_run.empresa_id AND deleted_at IS NULL
      AND status::text IN ('Pendente','Atrasado') AND valor=(p_run.result->>'valor')::numeric FOR UPDATE;
    v_ok:=FOUND;
  ELSIF v_operacao='marcar_pago' THEN
    PERFORM 1 FROM public.despesas WHERE id=v_id AND empresa_id=p_run.empresa_id AND deleted_at IS NULL
      AND status::text IN ('Pendente','Atrasado') AND valor=(p_run.result->>'valor')::numeric FOR UPDATE;
    v_ok:=FOUND;
  ELSIF v_operacao='pagar_fatura' THEN
    PERFORM 1 FROM public.faturas WHERE id=v_id AND empresa_id=p_run.empresa_id AND deleted_at IS NULL
      AND status::text<>'Paga' AND valor_total=(p_run.result->>'valor')::numeric FOR UPDATE;
    v_ok:=FOUND;
  ELSIF v_operacao='quitar_parcela' THEN
    SELECT sum(x.valor)=(p_run.result->>'valor')::numeric INTO v_ok FROM (
      SELECT t.valor FROM (
        SELECT valor,parcela_numero FROM public.receitas WHERE grupo_parcela=v_id AND empresa_id=p_run.empresa_id
          AND status::text IN ('Pendente','Atrasado') AND deleted_at IS NULL
        UNION ALL
        SELECT valor,parcela_numero FROM public.despesas WHERE grupo_parcela=v_id AND empresa_id=p_run.empresa_id
          AND status::text IN ('Pendente','Atrasado') AND deleted_at IS NULL
      ) t ORDER BY t.parcela_numero NULLS LAST LIMIT COALESCE((v_dados->>'quantidade')::int,9999)
    ) x;
    v_ok:=COALESCE(v_ok,false);
  END IF;
  IF NOT v_ok THEN RAISE EXCEPTION 'O registro mudou depois do pedido' USING ERRCODE='22023'; END IF;

  IF v_operacao='fechar_folha' THEN
    -- A conta da folha é a da tela, feita agora e com a permissão de quem aprova.
    v_dados:=v_dados||jsonb_build_object('linhas',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'pessoa_id',l.pessoa_id,'salario_fixo',l.salario_fixo,'total_area_projetada',l.total_area,
      'valor_m2',l.valor_m2,'adicional_variavel',l.total_variavel,'total_receber',l.total_receber)),'[]'::jsonb)
      FROM public.get_folha_preview((v_dados->>'mes')::int,(v_dados->>'ano')::int) l));
  END IF;

  INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,input,result)
  VALUES(p_run.empresa_id,p_run.created_by,
    CASE WHEN v_operacao LIKE 'criar\_%' OR v_operacao='fechar_folha' THEN v_operacao ELSE 'acao' END,'pending_review',
    jsonb_build_object('origem','mcp','pedido_id',p_run.id),
    CASE v_operacao
      WHEN 'marcar_recebido' THEN jsonb_build_object('acao',v_operacao,'receita_id',v_id,'data',v_dados->>'data')
      WHEN 'marcar_pago' THEN jsonb_build_object('acao',v_operacao,'despesa_id',v_id,'data',v_dados->>'data')
      WHEN 'quitar_parcela' THEN jsonb_build_object('acao',v_operacao,'grupo_id',v_id,'data',v_dados->>'data',
        'quantidade',v_dados->>'quantidade')
      WHEN 'pagar_fatura' THEN jsonb_build_object('acao',v_operacao,'fatura_id',v_id,'data',v_dados->>'data',
        'conta_id',v_dados->>'conta_id')
      ELSE v_dados
    END)
  RETURNING id INTO v_chat;

  CASE v_operacao
    WHEN 'criar_conta' THEN PERFORM public.criar_conta_agente(v_chat);
    WHEN 'criar_cartao' THEN PERFORM public.criar_cartao_agente(v_chat);
    WHEN 'criar_marco' THEN PERFORM public.criar_marco_agente(v_chat);
    WHEN 'criar_aditivo' THEN PERFORM public.criar_aditivo_agente(v_chat);
    WHEN 'fechar_folha' THEN PERFORM public.fechar_folha_agente(v_chat);
    ELSE PERFORM public.executar_acao_agente(v_chat);
  END CASE;
  SELECT COALESCE(entity_id,v_id) INTO v_id FROM public.agent_runs WHERE id=v_chat;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mcp_operacao_revisar(p_run_id uuid,p_aprovar boolean)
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

  IF p_aprovar AND v_operacao IN ('converter_lead','converter_proposta','criar_pessoa') THEN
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
    ELSIF v_operacao='criar_pessoa' THEN
      v_criado:=seguranca.mcp_operacao_aplicar_pessoa(v_run);
    ELSE
      PERFORM 1 FROM public.propostas WHERE id=v_registro AND empresa_id=v_empresa AND deleted_at IS NULL FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Proposta indisponível' USING ERRCODE='22023'; END IF;
      v_criado:=public.rpc_converter_proposta_projeto(v_registro);
    END IF;
  END IF;

  IF p_aprovar AND v_run.result->>'dominio'='financeiro' THEN
    v_criado:=seguranca.mcp_operacao_aplicar_financeiro(v_run);
  END IF;

  UPDATE public.agent_runs SET status=v_status,entity_id=v_criado,reviewed_by=v_usuario,reviewed_at=now()
    WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_operacao_revisao',
      -- O registro de auditoria não repete salário nem os dados da pessoa.
      CASE WHEN v_operacao='criar_pessoa' THEN v_run.result-'dados'-'valor' ELSE v_run.result END,jsonb_build_object('status',v_status,'criado_id',v_criado));
  RETURN jsonb_build_object('status',v_status,'criado_id',v_criado);
END;
$$;
