-- SPEC 174: a empresa que tem um Ultra Admin (a da própria Pilar, onde o leitor é testado) não tem limite de leitura.
-- Cliente segue igual: 5 por obra no mês e o teto da empresa pelo plano.

CREATE OR REPLACE FUNCTION public.obra_projeto_bloqueio(p_obra_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid;
  v_max_obras integer;
  v_mes timestamptz := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo';
BEGIN
  SELECT empresa_id INTO v_empresa FROM public.obras WHERE id = p_obra_id;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE empresa_id = v_empresa AND role = 'ultra_admin') THEN
    RETURN NULL;
  END IF;
  IF (SELECT count(*) FROM public.obra_projeto_uso WHERE obra_id = p_obra_id AND created_at >= v_mes) >= 5 THEN
    RETURN 'Esta obra já usou as 5 leituras do mês.';
  END IF;
  SELECT max_obras INTO v_max_obras FROM public.limites_empresa(v_empresa);
  -- sem teto de obras no plano: 20 obras, para o custo ter fim
  IF (SELECT count(*) FROM public.obra_projeto_uso WHERE empresa_id = v_empresa AND created_at >= v_mes)
     >= 5 * COALESCE(v_max_obras, 20) THEN
    RETURN 'A empresa já usou as leituras de projeto do mês.';
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.obra_projeto_bloqueio(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.obra_projeto_bloqueio(uuid) TO service_role;
