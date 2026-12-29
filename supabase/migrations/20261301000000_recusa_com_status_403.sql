-- As recusas do pre-request saíam como erro 500 (PGRST121): o PostgREST exige
-- 'headers' no DETAIL de um erro 'PGRST'. O bloqueio em si não muda.

CREATE OR REPLACE FUNCTION seguranca.pre_request_app_externo()
RETURNS void
LANGUAGE plpgsql STABLE SET search_path TO ''
AS $$
DECLARE
  v_metodo text := coalesce(current_setting('request.method', true), '');
  v_caminho text := coalesce(current_setting('request.path', true), '');
BEGIN
  IF seguranca.eh_app_externo()
     AND (v_metodo NOT IN ('GET', 'HEAD') OR NOT seguranca.pelo_conector()) THEN
    RAISE SQLSTATE 'PGRST' USING
      message = json_build_object(
        'code', 'PILAR_APP_EXTERNO',
        'message', 'Apps conectados à Pilar têm acesso somente leitura, pelo conector.'
      )::text,
      detail = json_build_object('status', 403, 'headers', json_build_object())::text;
  END IF;

  -- Empresa bloqueada: só o próprio perfil e a empresa, para mostrar o aviso.
  -- Fecha as funções SECURITY DEFINER que não passam pela RLS.
  IF seguranca.empresa_bloqueada()
     AND NOT (v_metodo IN ('GET', 'HEAD') AND v_caminho IN ('/profiles', '/empresas')) THEN
    RAISE SQLSTATE 'PGRST' USING
      message = json_build_object('code', 'PILAR_EMPRESA_SUSPENSA', 'message', 'empresa_suspensa')::text,
      detail = json_build_object('status', 403, 'headers', json_build_object())::text;
  END IF;
END;
$$;
