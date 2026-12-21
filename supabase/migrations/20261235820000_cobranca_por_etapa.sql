-- Cobrança por etapa (DECISOES 2026-12-01): ao lado das parcelas, o projeto pode ser cobrado por
-- etapas com percentual (a soma fecha 100%). Cada etapa tem um prazo limite e uma data de conclusão;
-- ao concluir, nasce o título a receber com vencimento = conclusão + N dias (padrão 5).
--
-- A etapa não vira receita antes de concluída: receitas continua sempre com vencimento, então
-- Financeiro, portal e aditivos seguem como estão. Antes da conclusão a etapa é "prevista" no
-- prazo limite; sem prazo limite ela cai em "A receber sem data". O valor é percentual x valor do
-- contrato no momento da conclusão (um aditivo já entra nas etapas que faltam).

CREATE TABLE IF NOT EXISTS public.projeto_marcos_cobranca (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  projeto_id uuid NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  ordem integer NOT NULL CHECK (ordem >= 1),
  nome text NOT NULL CHECK (length(btrim(nome)) > 0),
  percentual numeric(5,2) NOT NULL CHECK (percentual > 0 AND percentual <= 100),
  prazo_limite date,
  dias_para_pagar integer NOT NULL DEFAULT 5 CHECK (dias_para_pagar BETWEEN 0 AND 365),
  data_conclusao date,
  receita_id uuid REFERENCES public.receitas(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (projeto_id, ordem)
);

CREATE INDEX IF NOT EXISTS projeto_marcos_cobranca_projeto_idx ON public.projeto_marcos_cobranca (projeto_id);
CREATE INDEX IF NOT EXISTS projeto_marcos_cobranca_empresa_idx ON public.projeto_marcos_cobranca (empresa_id);

ALTER TABLE public.projeto_marcos_cobranca ENABLE ROW LEVEL SECURITY;

-- Dinheiro: só quem vê o financeiro. A escrita passa pelas funções abaixo.
REVOKE ALL ON public.projeto_marcos_cobranca FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.projeto_marcos_cobranca TO authenticated;
DROP POLICY IF EXISTS projeto_marcos_cobranca_select ON public.projeto_marcos_cobranca;
CREATE POLICY projeto_marcos_cobranca_select ON public.projeto_marcos_cobranca
  FOR SELECT TO authenticated
  USING (empresa_id = public.get_user_empresa_id() AND public.can_view_financeiro());

-- Define as etapas do projeto (cadastro e edição). Recusa se alguma já foi concluída: as concluídas
-- já viraram título a receber e não se refazem por aqui.
CREATE OR REPLACE FUNCTION public.rpc_salvar_marcos_cobranca(p_projeto_id uuid, p_marcos jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_empresa uuid;
  v_projeto_empresa uuid;
  v_item jsonb;
  v_ordem integer := 0;
  v_soma numeric := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_view_financeiro() THEN
    RAISE EXCEPTION 'Sem acesso ao financeiro' USING ERRCODE = '42501';
  END IF;
  v_empresa := public.get_user_empresa_id();

  SELECT empresa_id INTO v_projeto_empresa FROM public.projetos WHERE id = p_projeto_id AND deleted_at IS NULL;
  IF v_projeto_empresa IS NULL OR v_projeto_empresa <> v_empresa THEN
    RAISE EXCEPTION 'Projeto não encontrado' USING ERRCODE = 'P0002';
  END IF;

  IF p_marcos IS NULL OR jsonb_typeof(p_marcos) <> 'array' OR jsonb_array_length(p_marcos) < 1
     OR jsonb_array_length(p_marcos) > 30 THEN
    RAISE EXCEPTION 'Informe de 1 a 30 etapas' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.projeto_marcos_cobranca WHERE projeto_id = p_projeto_id AND data_conclusao IS NOT NULL) THEN
    RAISE EXCEPTION 'Há etapas já concluídas' USING ERRCODE = '23514';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_marcos) LOOP
    v_soma := v_soma + COALESCE((v_item->>'percentual')::numeric, 0);
  END LOOP;
  IF round(v_soma, 2) <> 100 THEN
    RAISE EXCEPTION 'A soma dos percentuais deve ser 100%%' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.projeto_marcos_cobranca WHERE projeto_id = p_projeto_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_marcos) LOOP
    v_ordem := v_ordem + 1;
    INSERT INTO public.projeto_marcos_cobranca
      (empresa_id, projeto_id, ordem, nome, percentual, prazo_limite, dias_para_pagar)
    VALUES (
      v_empresa, p_projeto_id, v_ordem,
      btrim(v_item->>'nome'),
      (v_item->>'percentual')::numeric,
      NULLIF(v_item->>'prazo_limite', '')::date,
      COALESCE(NULLIF(v_item->>'dias_para_pagar', '')::integer, 5)
    );
  END LOOP;

  RETURN v_ordem;
END;
$function$;

-- Conclui a etapa e gera o título a receber: vencimento = conclusão + dias para pagar.
-- A última etapa leva o resto (arredondamento), para a soma bater com o contrato. Idempotente.
CREATE OR REPLACE FUNCTION public.rpc_concluir_marco_cobranca(p_marco_id uuid, p_data date DEFAULT CURRENT_DATE)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_marco public.projeto_marcos_cobranca%ROWTYPE;
  v_projeto RECORD;
  v_valor numeric;
  v_ultima boolean;
  v_receita uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_view_financeiro() THEN
    RAISE EXCEPTION 'Sem acesso ao financeiro' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_marco FROM public.projeto_marcos_cobranca WHERE id = p_marco_id FOR UPDATE;
  IF NOT FOUND OR v_marco.empresa_id <> public.get_user_empresa_id() THEN
    RAISE EXCEPTION 'Etapa não encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_marco.data_conclusao IS NOT NULL THEN
    RETURN v_marco.receita_id;
  END IF;

  IF p_data IS NULL THEN
    RAISE EXCEPTION 'Informe a data de conclusão' USING ERRCODE = '22023';
  END IF;

  SELECT id, empresa_id, cliente_id, codigo_projeto, nome, valor_contrato INTO v_projeto
    FROM public.projetos WHERE id = v_marco.projeto_id AND deleted_at IS NULL;
  IF v_projeto.id IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF v_projeto.valor_contrato IS NULL OR v_projeto.valor_contrato <= 0 THEN
    RAISE EXCEPTION 'Projeto sem valor de contrato' USING ERRCODE = '22023';
  END IF;

  v_ultima := NOT EXISTS (
    SELECT 1 FROM public.projeto_marcos_cobranca WHERE projeto_id = v_marco.projeto_id AND ordem > v_marco.ordem
  );
  IF v_ultima THEN
    v_valor := v_projeto.valor_contrato - COALESCE((
      SELECT sum(round(v_projeto.valor_contrato * percentual / 100, 2))
        FROM public.projeto_marcos_cobranca WHERE projeto_id = v_marco.projeto_id AND ordem < v_marco.ordem
    ), 0);
  ELSE
    v_valor := round(v_projeto.valor_contrato * v_marco.percentual / 100, 2);
  END IF;

  INSERT INTO public.receitas (empresa_id, descricao, valor, data_vencimento, status, projeto_id, cliente_id)
  VALUES (
    v_projeto.empresa_id,
    COALESCE(v_projeto.codigo_projeto, v_projeto.nome) || ' - ' || v_marco.nome,
    v_valor,
    p_data + v_marco.dias_para_pagar,
    'Pendente',
    v_projeto.id,
    v_projeto.cliente_id
  ) RETURNING id INTO v_receita;

  UPDATE public.projeto_marcos_cobranca
     SET data_conclusao = p_data, receita_id = v_receita, updated_at = now()
   WHERE id = p_marco_id;

  RETURN v_receita;
END;
$function$;

REVOKE ALL ON FUNCTION public.rpc_salvar_marcos_cobranca(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_concluir_marco_cobranca(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_salvar_marcos_cobranca(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_concluir_marco_cobranca(uuid, date) TO authenticated;
