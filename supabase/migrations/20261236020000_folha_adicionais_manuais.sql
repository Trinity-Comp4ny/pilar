ALTER TABLE public.folha_pagamento
  ADD COLUMN adicionais_manuais jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE FUNCTION public.validar_adicionais_manuais_folha()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  adicional jsonb;
  valor numeric;
  total_adicionais numeric := 0;
  motivo text;
  projeto_nome text;
  adicionais jsonb := '[]'::jsonb;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.adicionais_manuais IS DISTINCT FROM OLD.adicionais_manuais
      OR (OLD.adicionais_manuais <> '[]'::jsonb AND (
        NEW.total_receber IS DISTINCT FROM OLD.total_receber
        OR NEW.empresa_id IS DISTINCT FROM OLD.empresa_id
        OR NEW.pessoa_id IS DISTINCT FROM OLD.pessoa_id
        OR NEW.mes IS DISTINCT FROM OLD.mes
        OR NEW.ano IS DISTINCT FROM OLD.ano
      )) THEN
      RAISE EXCEPTION 'Os adicionais da folha fechada não podem ser alterados.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.adicionais_manuais = '[]'::jsonb THEN
    RETURN NEW;
  END IF;

  IF public.can_view_folha() IS NOT TRUE
    OR NEW.empresa_id IS DISTINCT FROM public.get_user_empresa_id() THEN
    RAISE EXCEPTION 'Somente administradores da empresa podem lançar adicionais.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.pessoas
    WHERE id = NEW.pessoa_id AND empresa_id = NEW.empresa_id
  ) OR jsonb_typeof(NEW.adicionais_manuais) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Adicionais inválidos.';
  END IF;

  FOR adicional IN SELECT value FROM jsonb_array_elements(NEW.adicionais_manuais) LOOP
    motivo := btrim(coalesce(adicional->>'motivo', ''), E' \t\n\r');
    IF jsonb_typeof(adicional->'valor') IS DISTINCT FROM 'number'
      OR jsonb_typeof(adicional->'motivo') IS DISTINCT FROM 'string'
      OR char_length(motivo) NOT BETWEEN 1 AND 200 THEN
      RAISE EXCEPTION 'Informe o motivo e o valor do adicional.';
    END IF;
    valor := (adicional->>'valor')::numeric;
    IF valor <= 0 OR valor <> round(valor, 2) THEN
      RAISE EXCEPTION 'Informe um valor positivo em reais e centavos.';
    END IF;

    projeto_nome := NULL;
    IF adicional->>'projeto_id' IS NOT NULL THEN
      SELECT nome INTO projeto_nome FROM public.projetos
      WHERE id = (adicional->>'projeto_id')::uuid
        AND empresa_id = NEW.empresa_id AND deleted_at IS NULL;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Selecione um projeto ativo da empresa.';
      END IF;
    END IF;

    adicionais := adicionais || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'motivo', motivo, 'valor', valor, 'projeto_id', adicional->>'projeto_id', 'projeto_nome', projeto_nome
    )));
    total_adicionais := total_adicionais + valor;
  END LOOP;

  NEW.adicionais_manuais := adicionais;
  NEW.total_receber := round(coalesce(NEW.total_receber, coalesce(NEW.salario_fixo, 0) + coalesce(NEW.adicional_variavel, 0)), 2)
    + total_adicionais;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validar_adicionais_manuais_folha() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validar_adicionais_manuais_folha
  BEFORE INSERT OR UPDATE ON public.folha_pagamento
  FOR EACH ROW EXECUTE FUNCTION public.validar_adicionais_manuais_folha();
