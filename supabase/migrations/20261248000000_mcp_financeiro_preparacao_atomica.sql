-- Única porta de preparação do MCP financeiro. Chamada apenas pela Edge Function
-- após verificar o JWT (getUser); nunca concede POST ao token OAuth do usuário.
-- A própria transação trava e revalida consentimento, opt-in, sessão e perfil.
CREATE FUNCTION public.mcp_financeiro_preparar(p_rascunho jsonb, p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_empresa uuid := (p_rascunho->>'empresa_id')::uuid;
  v_usuario uuid := (p_rascunho->>'created_by')::uuid;
  v_client uuid := (p_rascunho->'input'->>'client_id')::uuid;
  v_grant seguranca.mcp_financeiro_grants%ROWTYPE;
  v_consent auth.oauth_consents%ROWTYPE;
  v_result jsonb := p_rascunho->'result';
  v_key text := p_rascunho->>'idempotency_key';
  v_fingerprint text := p_rascunho->'input'->>'fingerprint';
  v_run public.agent_runs%ROWTYPE;
BEGIN
  IF p_session_id IS NULL OR v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL
     OR COALESCE(v_key,'') !~ '^mcp-financeiro:[a-f0-9]{64}$'
     OR COALESCE(v_fingerprint,'') !~ '^[a-f0-9]{64}$'
     OR p_rascunho->>'agent_type' IS DISTINCT FROM 'mcp_lancamento_financeiro'
     OR p_rascunho->>'status' IS DISTINCT FROM 'pending_review'
     OR p_rascunho->'input'->>'origem' IS DISTINCT FROM 'mcp'
     OR jsonb_typeof(v_result) IS DISTINCT FROM 'object'
     OR COALESCE(v_result->>'tipo','') NOT IN ('receita','despesa')
     OR p_rascunho->>'entity_type' IS DISTINCT FROM v_result->>'tipo' THEN
    RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(v_result) k
      WHERE k NOT IN ('tipo','descricao','valor_centavos','data_vencimento','projeto_id'))
     OR jsonb_typeof(v_result->'descricao') IS DISTINCT FROM 'string'
     OR char_length(btrim(v_result->>'descricao')) NOT BETWEEN 1 AND 200
     OR jsonb_typeof(v_result->'valor_centavos') IS DISTINCT FROM 'number'
     OR COALESCE(v_result->>'valor_centavos','') !~ '^[1-9][0-9]{0,11}$'
     OR jsonb_typeof(v_result->'data_vencimento') IS DISTINCT FROM 'string'
     OR COALESCE(v_result->>'data_vencimento','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'Dados da solicitação inválidos' USING ERRCODE = '22023';
  END IF;
  IF (v_result->>'valor_centavos')::numeric > 100000000000
     OR (v_result->>'data_vencimento')::date NOT BETWEEN DATE '2000-01-01' AND DATE '2100-12-31' THEN
    RAISE EXCEPTION 'Valor ou data inválidos' USING ERRCODE = '22023';
  END IF;
  -- Mesma ordem de locks da concessão (consentimento -> grant). Uma revogação
  -- concorrente aguarda a transação ou vence antes dela; não há janela entre
  -- consultar autorização e inserir o pedido.
  SELECT c.* INTO v_consent FROM auth.oauth_consents c
  JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
  WHERE c.user_id=v_usuario AND c.client_id=v_client AND c.revoked_at IS NULL
  ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_financeiro_grants
  WHERE empresa_id=v_empresa AND usuario_id=v_usuario AND client_id=v_client
    AND consent_id=v_consent.id AND consent_granted_at=v_consent.granted_at AND revogado_em IS NULL
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM auth.sessions s
  WHERE s.id=p_session_id AND s.user_id=v_usuario AND s.oauth_client_id=v_client
    AND s.created_at BETWEEN v_consent.granted_at AND v_grant.habilitado_em
    AND (s.not_after IS NULL OR s.not_after > clock_timestamp())
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão indisponível' USING ERRCODE = '42501'; END IF;

  -- O usuário efetivo é derivado do perfil atual, não dos argumentos do modelo.
  -- Em impersonação, falhar fechado (não preparar com autoridade simulada).
  PERFORM 1 FROM public.profiles p WHERE p.id=v_usuario AND p.empresa_id=v_empresa
    AND p.desativado_em IS NULL AND (p.role IN ('admin','owner','ultra_admin') OR p.financeiro_delegado)
  FOR SHARE;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM public.impersonation_sessions i
      WHERE i.admin_id=v_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp()) THEN
    RAISE EXCEPTION 'Permissão financeira indisponível' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.empresas e WHERE e.id=v_empresa AND e.deleted_at IS NULL AND e.leitura_desde IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.pilar_subscriptions s WHERE s.empresa_id=v_empresa FOR SHARE;
  IF public.empresa_assinatura_suspensa(v_empresa) THEN
    RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE = '42501';
  END IF;
  IF v_result ? 'projeto_id' THEN
    IF jsonb_typeof(v_result->'projeto_id') IS DISTINCT FROM 'string' THEN
      RAISE EXCEPTION 'Projeto indisponível' USING ERRCODE = '42501';
    END IF;
    PERFORM 1 FROM public.projetos p
    WHERE p.id=(v_result->>'projeto_id')::uuid AND p.empresa_id=v_empresa AND p.deleted_at IS NULL
    FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Projeto indisponível' USING ERRCODE = '42501'; END IF;
  END IF;
  INSERT INTO public.agent_runs (empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
  VALUES (v_empresa,v_usuario,'mcp_lancamento_financeiro','pending_review',v_result->>'tipo',v_key,
    jsonb_build_object('origem','mcp','client_id',v_client,'fingerprint',v_fingerprint,
      'session_id',p_session_id,'consent_id',v_consent.id,'grant_habilitado_em',v_grant.habilitado_em),v_result)
  ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
  RETURNING * INTO v_run;
  IF NOT FOUND THEN
    SELECT * INTO v_run FROM public.agent_runs r
    WHERE r.empresa_id=v_empresa AND r.created_by=v_usuario AND r.idempotency_key=v_key
      AND r.agent_type='mcp_lancamento_financeiro' AND r.input->>'client_id'=v_client::text
      AND r.input->>'consent_id'=v_consent.id::text
      AND (r.input->>'grant_habilitado_em')::timestamptz=v_grant.habilitado_em;
    IF NOT FOUND THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE = '42501'; END IF;
  END IF;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status,'input',v_run.input,
      'empresa_id',v_run.empresa_id,'created_by',v_run.created_by,'agent_type',v_run.agent_type,
      'idempotency_key',v_run.idempotency_key);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_financeiro_preparar(jsonb,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mcp_financeiro_preparar(jsonb,uuid) TO service_role;
