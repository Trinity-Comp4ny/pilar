-- Cronograma do projeto: linha de base por disciplina e previsão que leva junto quem depende (SPEC 182).

-- 1. Linha de base: a data combinada quando o projeto saiu do planejamento. Só o banco escreve.
ALTER TABLE public.projeto_disciplinas ADD COLUMN data_fim_base date;
COMMENT ON COLUMN public.projeto_disciplinas.data_fim_base IS
  'Data combinada. Acompanha data_fim enquanto o projeto está em Planejamento e depois congela.';

ALTER TABLE public.projeto_disciplinas DISABLE TRIGGER USER;
UPDATE public.projeto_disciplinas d
SET data_fim_base = COALESCE(
  (SELECT c.previsao_anterior FROM public.disciplina_confirmacoes c
   WHERE c.disciplina_id = d.id AND c.previsao_aplicada_em IS NOT NULL
   ORDER BY c.previsao_aplicada_em LIMIT 1),
  d.data_fim);
ALTER TABLE public.projeto_disciplinas ENABLE TRIGGER USER;

CREATE FUNCTION public.tg_disciplina_linha_de_base() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.data_fim_base := CASE WHEN TG_OP = 'UPDATE' THEN OLD.data_fim_base END;
  IF NEW.data_fim IS NOT NULL AND (
    NEW.data_fim_base IS NULL
    OR EXISTS (SELECT 1 FROM public.projetos p WHERE p.id = NEW.projeto_id AND p.status = 'Planejamento')
  ) THEN
    NEW.data_fim_base := NEW.data_fim;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_disciplina_linha_de_base BEFORE INSERT OR UPDATE OF data_fim, data_fim_base
  ON public.projeto_disciplinas FOR EACH ROW EXECUTE FUNCTION public.tg_disciplina_linha_de_base();

-- 2. Aplicar a previsão pode reprogramar, na mesma transação, as disciplinas que dependem dela.
--    O prazo do projeto (contrato) nunca é tocado aqui.
DROP FUNCTION public.disciplina_previsao_aplicar(uuid);
CREATE FUNCTION public.disciplina_previsao_aplicar(p_confirmacao uuid, p_sucessoras jsonb DEFAULT '[]')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c record;
  v_s record;
BEGIN
  SELECT c.* INTO v_c FROM public.disciplina_confirmacoes c
  WHERE c.id = p_confirmacao AND c.empresa_id = public.get_user_empresa_id() AND c.previsao IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND OR seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'previsão não encontrada ou sem permissão' USING ERRCODE = '42501';
  END IF;
  IF v_c.previsao_aplicada_em IS NOT NULL THEN
    RETURN;
  END IF;
  UPDATE public.projeto_disciplinas SET data_fim = v_c.previsao WHERE id = v_c.disciplina_id;

  FOR v_s IN SELECT s.id, s.inicio, s.fim FROM jsonb_to_recordset(p_sucessoras) AS s(id uuid, inicio date, fim date)
  LOOP
    UPDATE public.projeto_disciplinas d SET data_inicio = v_s.inicio, data_fim = v_s.fim
    WHERE d.id = v_s.id AND d.projeto_id = v_c.projeto_id AND d.id <> v_c.disciplina_id
      AND d.data_fim_real IS NULL AND v_s.inicio <= v_s.fim;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'disciplina dependente inválida' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  UPDATE public.disciplina_confirmacoes SET previsao_aplicada_em = now() WHERE id = p_confirmacao;
END;
$$;
REVOKE ALL ON FUNCTION public.disciplina_previsao_aplicar(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.disciplina_previsao_aplicar(uuid, jsonb) TO authenticated;
