-- SPEC 220: obra por cômodo. O andamento de cada ambiente da planta, por etapa.
--
-- Pendura em obra_planta_ambiente, que já guarda a identidade do ambiente (pavimento, nome lido e posição):
-- a marcação volta para o lugar certo quando a planta é lida de novo.

CREATE TABLE public.obra_ambiente_etapa (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id     uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  ambiente_id    uuid NOT NULL REFERENCES public.obra_planta_ambiente(id) ON DELETE CASCADE,
  etapa          text NOT NULL CHECK (etapa IN ('alvenaria', 'instalacoes', 'contrapiso', 'revestimento', 'pintura')),
  situacao       text NOT NULL CHECK (situacao IN ('a_fazer', 'em_execucao', 'pronta', 'nao_se_aplica')),
  atualizado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ambiente_id, etapa)
);
CREATE INDEX idx_obra_ambiente_etapa_empresa ON public.obra_ambiente_etapa (empresa_id);
CREATE INDEX idx_obra_ambiente_etapa_atualizado_por ON public.obra_ambiente_etapa (atualizado_por);
COMMENT ON TABLE public.obra_ambiente_etapa IS
  'SPEC 220. Situação de cada etapa num ambiente da planta. Sem linha, a etapa ainda não foi marcada.';

ALTER TABLE public.obra_ambiente_etapa ENABLE ROW LEVEL SECURITY;
CREATE POLICY obra_ambiente_etapa_select ON public.obra_ambiente_etapa FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras')));
CREATE POLICY obra_ambiente_etapa_insert ON public.obra_ambiente_etapa FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')));
CREATE POLICY obra_ambiente_etapa_update ON public.obra_ambiente_etapa FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()));

REVOKE ALL ON public.obra_ambiente_etapa FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.obra_ambiente_etapa TO authenticated;
GRANT INSERT (ambiente_id, etapa, situacao), UPDATE (situacao) ON public.obra_ambiente_etapa TO authenticated;
GRANT ALL ON public.obra_ambiente_etapa TO service_role;

-- Quem marcou e quando saem do banco, não do app.
CREATE FUNCTION public.tg_obra_ambiente_etapa_autoria()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.atualizado_por := (SELECT auth.uid());
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_obra_ambiente_etapa_autoria() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_obra_ambiente_etapa_autoria BEFORE INSERT OR UPDATE ON public.obra_ambiente_etapa
  FOR EACH ROW EXECUTE FUNCTION public.tg_obra_ambiente_etapa_autoria();
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.obra_ambiente_etapa
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();
CREATE TRIGGER zz_mesma_empresa_ambiente_id BEFORE INSERT OR UPDATE ON public.obra_ambiente_etapa
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('ambiente_id', 'obra_planta_ambiente', 'id');

-- Marca a etapa e, na primeira vez, guarda o ambiente. SECURITY INVOKER: valem as policies de quem chama.
CREATE FUNCTION public.rpc_obra_ambiente_marcar(
  p_obra_id uuid, p_pavimento text, p_nome_lido text, p_x numeric, p_y numeric, p_etapa text, p_situacao text
)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_ambiente uuid;
BEGIN
  -- Duas pessoas marcando o mesmo ambiente novo ao mesmo tempo não podem criar dois.
  PERFORM pg_advisory_xact_lock(hashtextextended('obra_ambiente:' || p_obra_id::text, 0));

  -- Mesma regra de nomeSalvo (planta.ts): a leitura pode mover o ambiente um pouco.
  SELECT a.id INTO v_ambiente
    FROM public.obra_planta_ambiente a
   WHERE a.obra_id = p_obra_id AND a.pavimento = p_pavimento AND a.nome_lido = p_nome_lido
     AND sqrt(power(a.x - p_x, 2) + power(a.y - p_y, 2)) < 1.5
   ORDER BY sqrt(power(a.x - p_x, 2) + power(a.y - p_y, 2))
   LIMIT 1;

  IF v_ambiente IS NULL THEN
    INSERT INTO public.obra_planta_ambiente (obra_id, pavimento, nome_lido, x, y, nome)
    VALUES (p_obra_id, p_pavimento, p_nome_lido, p_x, p_y, left(btrim(p_nome_lido), 80))
    RETURNING id INTO v_ambiente;
  END IF;

  INSERT INTO public.obra_ambiente_etapa (ambiente_id, etapa, situacao)
  VALUES (v_ambiente, p_etapa, p_situacao)
  ON CONFLICT (ambiente_id, etapa) DO UPDATE SET situacao = EXCLUDED.situacao;
  RETURN v_ambiente;
END;
$$;
REVOKE ALL ON FUNCTION public.rpc_obra_ambiente_marcar(uuid, text, text, numeric, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_obra_ambiente_marcar(uuid, text, text, numeric, numeric, text, text) TO authenticated;
