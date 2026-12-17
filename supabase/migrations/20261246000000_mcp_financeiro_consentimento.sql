-- SPEC 151: opt-in da Pilar separado do consentimento OAuth padrão.
-- Nenhuma permissão de escrita da Data API/Storage é concedida.
-- A tabela fica fora dos schemas expostos, sem acesso direto dos clientes.
CREATE TABLE seguranca.mcp_financeiro_grants (
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  consent_id uuid NOT NULL,
  consent_granted_at timestamptz NOT NULL,
  habilitado_em timestamptz NOT NULL,
  revogado_em timestamptz,
  PRIMARY KEY (empresa_id, usuario_id, client_id)
);
ALTER TABLE seguranca.mcp_financeiro_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE seguranca.mcp_financeiro_grants FROM PUBLIC, anon, authenticated, service_role;

-- Somente o backend destas funções lê as tabelas internas de Auth. A sessão
-- precisa ainda existir, pertencer ao usuário e ser do app esperado.
-- Sessões novas, inclusive de reconexão, exigem novo opt-in humano (conservador).
CREATE FUNCTION seguranca.mcp_sessao_ativa(p_client_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.sessions s
    WHERE s.id::text = auth.jwt()->>'session_id'
      AND s.user_id = auth.uid()
      AND s.oauth_client_id IS NOT DISTINCT FROM p_client_id
      AND (s.not_after IS NULL OR s.not_after > now())
  );
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_sessao_ativa(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Regra de escrita efetiva: usuário ativo com sigilo financeiro e feature
-- disponível, empresa não excluída e fora da janela somente leitura/suspensão.
CREATE FUNCTION seguranca.mcp_financeiro_pode_preparar(p_empresa_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND p_empresa_id = public.get_user_empresa_id()
    AND public.can_view_financeiro()
    AND public.user_has_feature('financeiro', 'editor')
    AND EXISTS (
      SELECT 1 FROM public.empresas e
      WHERE e.id = p_empresa_id AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
    )
    AND NOT public.empresa_assinatura_suspensa(p_empresa_id);
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_financeiro_pode_preparar(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Consulta tanto para a futura UI de conexões quanto para o servidor MCP.
-- Devolve só um booleano sobre o próprio usuário, nunca credenciais ou grants
-- de terceiros. STABLE permite GET com o token externo sem relaxar a trava.
CREATE FUNCTION public.mcp_financeiro_permissao(p_client_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_externo boolean := seguranca.eh_app_externo();
BEGIN
  IF p_client_id IS NULL OR auth.uid() IS NULL OR
     NOT COALESCE(seguranca.mcp_financeiro_pode_preparar(v_empresa), false) THEN
    RETURN false;
  END IF;
  IF v_externo THEN
    IF auth.jwt()->>'client_id' IS DISTINCT FROM p_client_id::text
       OR NOT seguranca.mcp_sessao_ativa(p_client_id) THEN RETURN false; END IF;
  ELSIF NOT seguranca.mcp_sessao_ativa(NULL) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM seguranca.mcp_financeiro_grants g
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
REVOKE ALL ON FUNCTION public.mcp_financeiro_permissao(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mcp_financeiro_permissao(uuid) TO authenticated;

-- A sessão humana concede/revoga apenas seu próprio app/escritório. Não usa
-- flags editáveis pelo usuário, nem aceita uid/empresa por argumento.
-- Revogar é permitido mesmo depois de perder acesso financeiro ou assinatura.
CREATE FUNCTION public.mcp_financeiro_definir_permissao(p_client_id uuid, p_permitir boolean)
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
    UPDATE seguranca.mcp_financeiro_grants SET revogado_em = clock_timestamp()
    WHERE empresa_id = v_empresa AND usuario_id = v_usuario AND client_id = p_client_id
      AND revogado_em IS NULL;
    RETURN false;
  END IF;
  IF NOT COALESCE(seguranca.mcp_financeiro_pode_preparar(v_empresa), false) THEN
    RAISE EXCEPTION 'Sem acesso financeiro para preparar solicitações' USING ERRCODE = '42501';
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

  INSERT INTO seguranca.mcp_financeiro_grants
    (empresa_id, usuario_id, client_id, consent_id, consent_granted_at, habilitado_em, revogado_em)
  VALUES (v_empresa, v_usuario, p_client_id, v_consent_id, v_granted_at, v_agora, NULL)
  ON CONFLICT (empresa_id, usuario_id, client_id) DO UPDATE SET
    consent_id = EXCLUDED.consent_id, consent_granted_at = EXCLUDED.consent_granted_at,
    habilitado_em = EXCLUDED.habilitado_em, revogado_em = NULL;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_financeiro_definir_permissao(uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mcp_financeiro_definir_permissao(uuid, boolean) TO authenticated;
