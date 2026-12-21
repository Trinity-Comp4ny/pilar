-- IP do rate limit por login: cf-connecting-ip primeiro (pentest 20/12/2026, F1/F2).
--
-- `x-real-ip` e `x-forwarded-for` chegam com o valor que o cliente mandou, então quem roda
-- `X-Forwarded-For: 10.99.<i>.<rand>` ganha um balde de IP novo a cada chamada e o teto de 30/15min
-- some. `cf-connecting-ip` é escrito pelo Cloudflare na frente do Supabase, que descarta o valor
-- do cliente. Sem esse header o comportamento é o de antes (x-real-ip, depois o primeiro hop do
-- x-forwarded-for). Só o trecho que calcula `v_ip` muda: corpo, grants e assinaturas iguais às de
-- 20260508000000 (guard_login_attempt) e 20261101000000 (portal_login, campo_login).
-- O teto por e-mail (que também permite o lockout do F1) não muda aqui.

CREATE OR REPLACE FUNCTION public.guard_login_attempt(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email_norm    TEXT;
  v_ip            TEXT;
  v_allowed_email BOOLEAN;
  v_allowed_ip    BOOLEAN;
BEGIN
  v_email_norm := lower(trim(p_email));

  IF v_email_norm = '' OR v_email_norm !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' THEN
    RETURN FALSE;
  END IF;

  v_ip := COALESCE(nullif(trim(COALESCE(
    nullif(current_setting('request.headers', true)::json->>'cf-connecting-ip', ''),
    nullif(current_setting('request.headers', true)::json->>'x-real-ip', ''),
    split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1)
  )), ''), 'unknown');

  -- 10 tentativas / 15 min por email
  v_allowed_email := public.check_rate_limit('login_attempt_email', v_email_norm, 10, 900);
  -- 30 tentativas / 15 min por IP
  v_allowed_ip    := public.check_rate_limit('login_attempt_ip', v_ip, 30, 900);

  RETURN v_allowed_email AND v_allowed_ip;
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_login(p_email text, p_senha text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_rec RECORD;
  v_email_norm TEXT;
  v_allowed BOOLEAN;
  v_ip TEXT;
  v_id UUID;
  v_cliente_id UUID;
  v_empresa_id UUID;
  v_nome TEXT;
  v_email TEXT;
  v_must_change BOOLEAN;
  v_token_plain TEXT;
  v_token_hash TEXT;
  v_achou_conta BOOLEAN := FALSE;
BEGIN
  v_email_norm := lower(trim(p_email));

  -- Teto por IP (camada extra, nao substitui o limite por email). x-forwarded-for
  -- pode vir "client, proxy1, proxy2": pega o primeiro salto. So aplica quando o IP
  -- e conhecido, para nao jogar todo mundo num balde 'unknown' compartilhado.
  v_ip := nullif(trim(COALESCE(
    nullif(current_setting('request.headers', true)::json->>'cf-connecting-ip', ''),
    nullif(current_setting('request.headers', true)::json->>'x-real-ip', ''),
    split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1)
  )), '');
  IF v_ip IS NOT NULL AND v_ip <> '' THEN
    IF NOT public.check_rate_limit('portal_login_ip', v_ip, 30, 900) THEN
      RAISE EXCEPTION 'Muitas tentativas. Aguarde 15 minutos e tente novamente.';
    END IF;
  END IF;

  v_allowed := public.check_rate_limit('portal_login', v_email_norm, 5, 900);
  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Muitas tentativas. Aguarde 15 minutos e tente novamente.';
  END IF;

  -- Email e unico por empresa (nao global): pode haver mais de uma conta com o
  -- mesmo email em empresas diferentes. Entra na primeira conta ativa cuja senha
  -- confere. Falha silenciosa e generica evita enumeration de conta/empresa.
  FOR v_rec IN
    SELECT id, cliente_id, empresa_id, nome, email, senha_hash, ativo, must_change_password
    FROM cliente_portal_accounts
    WHERE email = v_email_norm
  LOOP
    v_achou_conta := TRUE;
    IF v_rec.ativo
       AND v_rec.senha_hash IS NOT NULL
       AND crypt(p_senha, v_rec.senha_hash) = v_rec.senha_hash THEN
      v_id := v_rec.id;
      v_cliente_id := v_rec.cliente_id;
      v_empresa_id := v_rec.empresa_id;
      v_nome := v_rec.nome;
      v_email := v_rec.email;
      v_must_change := v_rec.must_change_password;
      EXIT;
    END IF;
  END LOOP;

  IF v_id IS NULL THEN
    -- Sem conta para o e-mail: gasta o mesmo bcrypt de quem tem conta, para o tempo
    -- de resposta nao distinguir e-mail cadastrado de nao cadastrado.
    IF NOT v_achou_conta THEN
      PERFORM crypt(p_senha, gen_salt('bf'));
    END IF;
    RETURN NULL;
  END IF;

  v_token_plain := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_token_plain, 'sha256'), 'hex');

  UPDATE cliente_portal_accounts
  SET token_sessao = v_token_hash,
      token_expira_em = NOW() + INTERVAL '7 days',
      ultimo_acesso = NOW()
  WHERE id = v_id;

  RETURN json_build_object(
    'token', v_token_plain,
    'id', v_id,
    'cliente_id', v_cliente_id,
    'empresa_id', v_empresa_id,
    'nome', v_nome,
    'email', v_email,
    'must_change_password', COALESCE(v_must_change, false)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.campo_login(p_email text, p_senha text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_acc        public.campo_accounts;
  v_token      text;
  v_email_norm text := lower(trim(p_email));
  v_ip         text;
BEGIN
  v_ip := nullif(trim(COALESCE(
    nullif(current_setting('request.headers', true)::json->>'cf-connecting-ip', ''),
    nullif(current_setting('request.headers', true)::json->>'x-real-ip', ''),
    split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1)
  )), '');
  IF v_ip IS NOT NULL AND v_ip <> '' THEN
    IF NOT public.check_rate_limit('campo_login_ip', v_ip, 30, 900) THEN
      RETURN json_build_object('ok', false, 'erro', 'Muitas tentativas. Aguarde 15 minutos e tente novamente.');
    END IF;
  END IF;

  IF NOT public.check_rate_limit('campo_login', v_email_norm, 5, 900) THEN
    RETURN json_build_object('ok', false, 'erro', 'Muitas tentativas. Aguarde 15 minutos e tente novamente.');
  END IF;

  SELECT * INTO v_acc
  FROM public.campo_accounts
  WHERE email = v_email_norm AND ativo = true
  LIMIT 1;

  -- Email inexistente: roda um bcrypt dummy para o tempo de resposta não
  -- denunciar a existência do email (mitiga enumeração por timing). Mensagem
  -- genérica em ambos os casos.
  IF v_acc.id IS NULL OR v_acc.senha_hash IS NULL THEN
    PERFORM crypt(p_senha, gen_salt('bf'));
    RETURN json_build_object('ok', false, 'erro', 'Email ou senha inválidos');
  END IF;
  IF crypt(p_senha, v_acc.senha_hash) <> v_acc.senha_hash THEN
    RETURN json_build_object('ok', false, 'erro', 'Email ou senha inválidos');
  END IF;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  UPDATE public.campo_accounts
  SET token_sessao    = encode(extensions.digest(v_token, 'sha256'), 'hex'),
      token_expira_em = now() + interval '30 days',
      ultimo_acesso   = now()
  WHERE id = v_acc.id;

  RETURN json_build_object(
    'ok', true,
    'token', v_token,
    'obra_id', v_acc.obra_id,
    'empresa_id', v_acc.empresa_id,
    'nome', v_acc.nome,
    'must_change_senha', v_acc.must_change_senha
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
