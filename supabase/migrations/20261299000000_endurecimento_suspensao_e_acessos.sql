-- Suspensão de empresa passa a valer, contas desativadas perdem os poderes de
-- papel na hora, e alguns campos e portas deixam de ser graváveis ou chamáveis
-- direto pela API.

-- 1. Empresa suspensa ou arquivada: ninguém dela lê nem grava (ultra_admin passa).
CREATE OR REPLACE FUNCTION seguranca.empresa_bloqueada()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p JOIN public.empresas e ON e.id = p.empresa_id
    WHERE p.id = auth.uid() AND p.role <> 'ultra_admin' AND e.status <> 'active'
  );
$$;

-- Empresa do próprio usuário mesmo bloqueada: só para ele ler o nome e o status.
CREATE OR REPLACE FUNCTION seguranca.minha_empresa_cadastrada()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT empresa_id FROM public.profiles WHERE id = auth.uid() AND desativado_em IS NULL;
$$;

REVOKE ALL ON FUNCTION seguranca.empresa_bloqueada() FROM PUBLIC;
REVOKE ALL ON FUNCTION seguranca.minha_empresa_cadastrada() FROM PUBLIC;
GRANT USAGE ON SCHEMA seguranca TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION seguranca.empresa_bloqueada() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION seguranca.minha_empresa_cadastrada() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_user_empresa_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT empresa_id FROM public.profiles
  WHERE id = auth.uid() AND desativado_em IS NULL AND NOT seguranca.empresa_bloqueada()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.my_empresa_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.get_user_empresa_id();
$$;

DROP POLICY IF EXISTS "Ver própria empresa" ON public.empresas;
CREATE POLICY "Ver própria empresa" ON public.empresas
  FOR SELECT USING (id = (SELECT seguranca.minha_empresa_cadastrada()));

DROP POLICY IF EXISTS "Ver o próprio profile" ON public.profiles;
CREATE POLICY "Ver o próprio profile" ON public.profiles
  FOR SELECT USING (id = (SELECT auth.uid()) AND desativado_em IS NULL);

-- Ao suspender, as sessões de portal e Campo caem; enquanto durar, não abre outra.
CREATE OR REPLACE FUNCTION public.tg_empresa_derruba_sessoes_externas()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status <> 'active' AND NEW.status IS DISTINCT FROM OLD.status THEN
    UPDATE public.cliente_portal_accounts SET token_sessao = NULL, token_expira_em = NULL WHERE empresa_id = NEW.id;
    UPDATE public.campo_accounts SET token_sessao = NULL, token_expira_em = NULL WHERE empresa_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.tg_sessao_externa_empresa_ativa()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.token_sessao IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.empresas e WHERE e.id = NEW.empresa_id AND e.status <> 'active') THEN
    RAISE EXCEPTION 'empresa_suspensa' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_empresa_derruba_sessoes_externas() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_sessao_externa_empresa_ativa() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_empresa_derruba_sessoes_externas ON public.empresas;
CREATE TRIGGER trg_empresa_derruba_sessoes_externas
  AFTER UPDATE OF status ON public.empresas
  FOR EACH ROW EXECUTE FUNCTION public.tg_empresa_derruba_sessoes_externas();

DROP TRIGGER IF EXISTS trg_sessao_portal_empresa_ativa ON public.cliente_portal_accounts;
CREATE TRIGGER trg_sessao_portal_empresa_ativa
  BEFORE INSERT OR UPDATE OF token_sessao ON public.cliente_portal_accounts
  FOR EACH ROW EXECUTE FUNCTION public.tg_sessao_externa_empresa_ativa();

DROP TRIGGER IF EXISTS trg_sessao_campo_empresa_ativa ON public.campo_accounts;
CREATE TRIGGER trg_sessao_campo_empresa_ativa
  BEFORE INSERT OR UPDATE OF token_sessao ON public.campo_accounts
  FOR EACH ROW EXECUTE FUNCTION public.tg_sessao_externa_empresa_ativa();

-- 2 e 3. Só o ultra_admin muda o status; trocar o CNPJ derruba a verificação.
CREATE OR REPLACE FUNCTION public.tg_empresa_campos_protegidos()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF coalesce(auth.role(), '') <> 'authenticated' OR public.is_ultra_admin() THEN
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Só a Pilar muda o status da empresa' USING ERRCODE = '42501';
  END IF;
  IF OLD.documento_verificado_em IS NOT NULL
     AND regexp_replace(coalesce(NEW.cnpj, ''), '\D', '', 'g')
         IS DISTINCT FROM regexp_replace(coalesce(OLD.cnpj, ''), '\D', '', 'g') THEN
    NEW.documento_verificado_em := NULL;
    NEW.documento_verificacao := NULL;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_empresa_campos_protegidos() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_empresa_campos_protegidos ON public.empresas;
CREATE TRIGGER trg_empresa_campos_protegidos
  BEFORE UPDATE ON public.empresas
  FOR EACH ROW EXECUTE FUNCTION public.tg_empresa_campos_protegidos();

-- 4. Conta desativada perde o papel na hora, sem esperar o token expirar.
-- Atenção: estas funções nunca devolvem NULL para conta desativada, senão um
-- "IF NOT has_role(...)" deixaria passar em vez de barrar.
CREATE OR REPLACE FUNCTION public.has_role(VARIADIC allowed_roles public.user_role[])
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_role public.user_role;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid() AND desativado_em IS NULL;
  RETURN COALESCE(
    v_role = 'ultra_admin'
      OR v_role = ANY(allowed_roles)
      OR (v_role = 'owner' AND 'admin' = ANY(allowed_roles)),
    false);
END;
$$;

CREATE OR REPLACE FUNCTION public.current_effective_role()
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_target TEXT;
  v_real TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND desativado_em IS NOT NULL) THEN
    RETURN 'desativado';
  END IF;

  SELECT target_role INTO v_target
  FROM public.impersonation_sessions
  WHERE admin_id = auth.uid() AND ended_at IS NULL AND expires_at > NOW()
  ORDER BY started_at DESC
  LIMIT 1;

  IF v_target IS NOT NULL THEN
    RETURN v_target;
  END IF;

  SELECT role::TEXT INTO v_real FROM public.profiles WHERE id = auth.uid();
  RETURN v_real;
END;
$$;

-- As demais são reescritas a partir da própria definição, só com o filtro.
DO $$
DECLARE
  f record;
  v_def text;
  v_nova text;
BEGIN
  FOR f IN
    SELECT p.oid, p.proname
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('is_company_admin', 'can_view_financeiro', 'set_access_profile',
                        'start_impersonation', 'request_data_export')
  LOOP
    v_def := pg_get_functiondef(f.oid);
    CONTINUE WHEN v_def ~ 'desativado_em';
    v_nova := regexp_replace(
      v_def,
      '(FROM\s+public\.profiles\s+WHERE\s+id\s*=\s*auth\.uid\(\))',
      '\1 AND desativado_em IS NULL',
      'gi'
    );
    IF v_nova = v_def THEN
      RAISE EXCEPTION 'filtro de conta desativada não aplicado em %', f.proname;
    END IF;
    IF f.proname = 'request_data_export' THEN
      v_nova := regexp_replace(
        v_nova,
        'INSERT INTO public\.data_export_requests',
        'IF v_empresa_id IS NULL THEN RETURN json_build_object(''error'', ''forbidden''); END IF; INSERT INTO public.data_export_requests'
      );
    END IF;
    EXECUTE v_nova;
  END LOOP;
END $$;

-- 5. Login do portal e do Campo só pela função acesso-login (que confere o captcha).
REVOKE EXECUTE ON FUNCTION public.portal_login(text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.campo_login(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_login(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.campo_login(text, text) TO service_role;

-- 6. App conectado (ChatGPT, Claude) só lê por meio do conector, que se identifica
-- com um segredo gerado aqui e lido apenas pela service_role.
CREATE TABLE IF NOT EXISTS seguranca.segredo_conector (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  segredo text NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex')
);
ALTER TABLE seguranca.segredo_conector ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seguranca.segredo_conector FROM PUBLIC, anon, authenticated;
INSERT INTO seguranca.segredo_conector (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.segredo_do_conector()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT segredo FROM seguranca.segredo_conector; $$;
REVOKE ALL ON FUNCTION public.segredo_do_conector() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.segredo_do_conector() TO service_role;

CREATE OR REPLACE FUNCTION seguranca.pelo_conector()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce(
    nullif(current_setting('request.headers', true), '')::json ->> 'x-pilar-conector'
      = (SELECT segredo FROM seguranca.segredo_conector),
    false);
$$;
REVOKE ALL ON FUNCTION seguranca.pelo_conector() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION seguranca.pelo_conector() TO anon, authenticated, service_role;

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
      detail = json_build_object('status', 403)::text;
  END IF;

  -- Empresa bloqueada: só o próprio perfil e a empresa, para mostrar o aviso.
  -- Fecha as funções SECURITY DEFINER que não passam pela RLS.
  IF seguranca.empresa_bloqueada()
     AND NOT (v_metodo IN ('GET', 'HEAD') AND v_caminho IN ('/profiles', '/empresas')) THEN
    RAISE SQLSTATE 'PGRST' USING
      message = json_build_object('code', 'PILAR_EMPRESA_SUSPENSA', 'message', 'empresa_suspensa')::text,
      detail = json_build_object('status', 403)::text;
  END IF;
END;
$$;

DROP POLICY IF EXISTS app_externo_nao_le ON storage.objects;
CREATE POLICY app_externo_nao_le ON storage.objects
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT seguranca.eh_app_externo());

-- 7. Tipos aceitos nos buckets: sem HTML nem SVG.
UPDATE storage.buckets SET allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif']
  WHERE id = 'user-avatars';
UPDATE storage.buckets SET allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','application/pdf']
  WHERE id = 'obra-campo';
UPDATE storage.buckets SET allowed_mime_types = ARRAY['audio/*']
  WHERE id = 'obra-registro-audio';
UPDATE storage.buckets SET allowed_mime_types = ARRAY['application/pdf','image/jpeg','image/png','image/webp',
    'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']
  WHERE id = 'propostas-docs';
UPDATE storage.buckets SET allowed_mime_types = ARRAY['application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/octet-stream']
  WHERE id = 'proposta-templates';
