-- SPEC 174: limite de leituras de projeto. 5 por obra no mês; na empresa, 5 por obra ativa do plano.
-- Só leitura concluída conta. Quem escreve é o servidor de leitura (service_role).

CREATE TABLE public.obra_projeto_uso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  -- sem cascata: apagar a obra não devolve leituras ao mês da empresa
  obra_id uuid REFERENCES public.obras(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX obra_projeto_uso_empresa ON public.obra_projeto_uso (empresa_id, created_at);
CREATE INDEX obra_projeto_uso_obra ON public.obra_projeto_uso (obra_id);

ALTER TABLE public.obra_projeto_uso ENABLE ROW LEVEL SECURITY;

CREATE POLICY obra_projeto_uso_select ON public.obra_projeto_uso
  FOR SELECT TO authenticated USING (empresa_id = (SELECT public.get_user_empresa_id()));

REVOKE ALL ON public.obra_projeto_uso FROM public, anon, authenticated;
GRANT SELECT ON public.obra_projeto_uso TO authenticated;
GRANT ALL ON public.obra_projeto_uso TO service_role;

-- Motivo para não ler agora, ou NULL quando pode.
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
