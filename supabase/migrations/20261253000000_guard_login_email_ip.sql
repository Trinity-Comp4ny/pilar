-- guard_login_attempt: balde por e-mail + IP em vez de só e-mail (pentest 20/12/2026, F1).
--
-- A senha em si continua protegida pelo limite do Supabase Auth (GoTrue). campo_login e
-- portal_login NÃO mudam: neles o limite por e-mail é a única proteção contra força bruta da
-- senha, então trocar por e-mail+IP abriria força bruta distribuída. O teto por IP (30/15min) fica.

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

  -- 10 tentativas / 15 min por par e-mail + IP. Antes o balde era só do e-mail: qualquer anônimo
  -- chamava o guard 10 vezes e trancava o login da vítima (pentest 20/12/2026, F1). Agora o
  -- atacante esgota o balde dele, e a vítima, de outro IP, entra normal. Sem IP conhecido o par
  -- vira "e-mail|unknown": o comportamento antigo, para não deixar o balde aberto.
  v_allowed_email := public.check_rate_limit('login_attempt_email_ip', v_email_norm || '|' || v_ip, 10, 900);
  -- 30 tentativas / 15 min por IP
  v_allowed_ip    := public.check_rate_limit('login_attempt_ip', v_ip, 30, 900);

  RETURN v_allowed_email AND v_allowed_ip;
END;
$$;


NOTIFY pgrst, 'reload schema';
