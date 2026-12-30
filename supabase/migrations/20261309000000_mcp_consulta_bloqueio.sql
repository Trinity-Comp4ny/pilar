-- Conector MCP: nível "Sem acesso" por área. Sem linha aqui, o app consulta o que a pessoa vê na
-- Pilar; com linha, a função mcp não devolve nada daquela área. Vale pelo nome do app, porque
-- cada reconexão registra um client_id novo e o bloqueio não pode sumir sozinho.

CREATE TABLE seguranca.mcp_consulta_bloqueios (
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app text NOT NULL,
  dominio text NOT NULL CHECK (dominio IN (
    'leads','clientes','propostas','projetos','tarefas','disciplinas','documentos',
    'obras','pessoas','apoio_financeiro','financeiro')),
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, app, dominio)
);
ALTER TABLE seguranca.mcp_consulta_bloqueios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seguranca.mcp_consulta_bloqueios FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.mcp_consulta_bloqueios(p_client_id uuid)
RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_app text;
BEGIN
  IF auth.uid() IS NULL OR p_client_id IS NULL
    OR (seguranca.eh_app_externo() AND auth.jwt()->>'client_id' IS DISTINCT FROM p_client_id::text)
  THEN RAISE EXCEPTION 'Sem acesso' USING ERRCODE='42501'; END IF;
  SELECT lower(btrim(COALESCE(a.client_name, a.id::text))) INTO v_app
    FROM auth.oauth_clients a WHERE a.id=p_client_id;
  IF v_app IS NULL THEN RAISE EXCEPTION 'App desconhecido' USING ERRCODE='42501'; END IF;
  RETURN ARRAY(SELECT b.dominio FROM seguranca.mcp_consulta_bloqueios b
    WHERE b.usuario_id=auth.uid() AND b.app=v_app ORDER BY b.dominio);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_consulta_bloqueios(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_consulta_bloqueios(uuid) TO authenticated;

CREATE FUNCTION public.mcp_consulta_bloquear(p_client_id uuid, p_dominios text[], p_bloquear boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_usuario uuid:=auth.uid(); v_app text;
BEGIN
  -- Só a pessoa, na Pilar: o app conectado nunca muda o próprio acesso.
  IF v_usuario IS NULL OR p_client_id IS NULL OR p_dominios IS NULL OR p_bloquear IS NULL
    OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL)
  THEN RAISE EXCEPTION 'Sessão humana necessária' USING ERRCODE='42501'; END IF;
  SELECT lower(btrim(COALESCE(a.client_name, a.id::text))) INTO v_app
    FROM auth.oauth_clients a
    JOIN auth.oauth_consents c ON c.client_id=a.id AND c.user_id=v_usuario
    WHERE a.id=p_client_id LIMIT 1;
  IF v_app IS NULL THEN RAISE EXCEPTION 'App não conectado' USING ERRCODE='42501'; END IF;
  IF p_bloquear THEN
    INSERT INTO seguranca.mcp_consulta_bloqueios(usuario_id, app, dominio)
      SELECT v_usuario, v_app, d FROM unnest(p_dominios) d
      ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM seguranca.mcp_consulta_bloqueios
      WHERE usuario_id=v_usuario AND app=v_app AND dominio=ANY(p_dominios);
  END IF;
  RETURN p_bloquear;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_consulta_bloquear(uuid,text[],boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_consulta_bloquear(uuid,text[],boolean) TO authenticated;
