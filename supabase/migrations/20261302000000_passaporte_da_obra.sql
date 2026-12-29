-- SPEC 221: passaporte da obra. O que o escritório escolhe registrar de cada ambiente para entregar ao dono:
-- fotos de antes de fechar a parede, materiais, garantias e manutenção.
--
-- O ambiente é próprio do passaporte, e não obra_planta_ambiente: obra sem planta lida também tem passaporte.

CREATE TABLE public.obra_passaporte_ambiente (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id     uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  nome        text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 80),
  pavimento   text CHECK (length(pavimento) <= 80),
  area_m2     numeric(10,2) CHECK (area_m2 > 0),
  observacoes text CHECK (length(observacoes) <= 2000),
  ordem       integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, obra_id)
);
CREATE INDEX idx_obra_passaporte_ambiente_empresa ON public.obra_passaporte_ambiente (empresa_id);
CREATE INDEX idx_obra_passaporte_ambiente_obra ON public.obra_passaporte_ambiente (obra_id, ordem);
COMMENT ON TABLE public.obra_passaporte_ambiente IS 'SPEC 221. Ambiente do passaporte da obra, digitado ou trazido da planta.';

CREATE TABLE public.obra_passaporte_item (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id     uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  ambiente_id uuid,
  tipo        text NOT NULL CHECK (tipo IN ('material', 'garantia', 'manutencao', 'equipe')),
  titulo      text NOT NULL CHECK (length(btrim(titulo)) BETWEEN 1 AND 160),
  onde        text CHECK (length(onde) <= 160),
  referencia  text CHECK (length(referencia) <= 160),
  responsavel text CHECK (length(responsavel) <= 160),
  contato     text CHECK (length(contato) <= 80),
  frequencia  text CHECK (length(frequencia) <= 80),
  vale_ate    date,
  ordem       integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  -- O ambiente é sempre da mesma obra. Nulo: vale para a obra toda.
  FOREIGN KEY (ambiente_id, obra_id) REFERENCES public.obra_passaporte_ambiente (id, obra_id) ON DELETE CASCADE
);
CREATE INDEX idx_obra_passaporte_item_empresa ON public.obra_passaporte_item (empresa_id);
CREATE INDEX idx_obra_passaporte_item_obra ON public.obra_passaporte_item (obra_id);
CREATE INDEX idx_obra_passaporte_item_ambiente ON public.obra_passaporte_item (ambiente_id, obra_id);
COMMENT ON TABLE public.obra_passaporte_item IS
  'SPEC 221. Material, garantia, manutenção ou quem fez (equipe). Sem ambiente, vale para a obra toda.';

CREATE TABLE public.obra_passaporte_foto (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id     uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  ambiente_id uuid,
  -- Apagar o registro apaga o arquivo do Storage: a foto sai do passaporte junto.
  registro_id uuid NOT NULL REFERENCES public.obra_registro(id) ON DELETE CASCADE,
  path        text NOT NULL,
  legenda     text CHECK (length(legenda) <= 160),
  ordem       integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  -- Sem ambiente é a foto da capa: uma por obra. No ambiente, cada foto entra uma vez.
  UNIQUE NULLS NOT DISTINCT (obra_id, ambiente_id, path),
  FOREIGN KEY (ambiente_id, obra_id) REFERENCES public.obra_passaporte_ambiente (id, obra_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX uq_obra_passaporte_foto_capa ON public.obra_passaporte_foto (obra_id) WHERE ambiente_id IS NULL;
CREATE INDEX idx_obra_passaporte_foto_empresa ON public.obra_passaporte_foto (empresa_id);
CREATE INDEX idx_obra_passaporte_foto_ambiente ON public.obra_passaporte_foto (ambiente_id, obra_id);
CREATE INDEX idx_obra_passaporte_foto_registro ON public.obra_passaporte_foto (registro_id);
COMMENT ON TABLE public.obra_passaporte_foto IS
  'SPEC 221. Foto de um registro da obra escolhida para o passaporte. Sem ambiente é a capa.';

-- A foto tem de ser uma das fotos daquele registro, e o registro tem de ser desta obra: sem isso dava para apontar
-- o passaporte para qualquer arquivo do bucket.
CREATE FUNCTION public.tg_obra_passaporte_foto_do_registro()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.obra_registro r
     WHERE r.id = NEW.registro_id AND r.obra_id = NEW.obra_id AND NEW.path = ANY (r.fotos)
  ) THEN
    RAISE EXCEPTION 'A foto não é de um registro desta obra' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_obra_passaporte_foto_do_registro() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_obra_passaporte_foto_do_registro
  BEFORE INSERT OR UPDATE OF registro_id, path, obra_id ON public.obra_passaporte_foto
  FOR EACH ROW EXECUTE FUNCTION public.tg_obra_passaporte_foto_do_registro();

CREATE TRIGGER trg_obra_passaporte_ambiente_updated_at BEFORE UPDATE ON public.obra_passaporte_ambiente
  FOR EACH ROW EXECUTE FUNCTION public.tg_pilar_touch_updated_at();
CREATE TRIGGER trg_obra_passaporte_item_updated_at BEFORE UPDATE ON public.obra_passaporte_item
  FOR EACH ROW EXECUTE FUNCTION public.tg_pilar_touch_updated_at();

ALTER TABLE public.obra_passaporte_ambiente ENABLE ROW LEVEL SECURITY;
CREATE POLICY obra_passaporte_ambiente_select ON public.obra_passaporte_ambiente FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras')));
CREATE POLICY obra_passaporte_ambiente_insert ON public.obra_passaporte_ambiente FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')));
CREATE POLICY obra_passaporte_ambiente_update ON public.obra_passaporte_ambiente FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()));
CREATE POLICY obra_passaporte_ambiente_delete ON public.obra_passaporte_ambiente FOR DELETE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')));
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.obra_passaporte_ambiente
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();
CREATE TRIGGER zz_mesma_empresa_obra_id BEFORE INSERT OR UPDATE ON public.obra_passaporte_ambiente
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('obra_id', 'obras', 'id');
REVOKE ALL ON public.obra_passaporte_ambiente FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.obra_passaporte_ambiente TO authenticated;
GRANT ALL ON public.obra_passaporte_ambiente TO service_role;

ALTER TABLE public.obra_passaporte_item ENABLE ROW LEVEL SECURITY;
CREATE POLICY obra_passaporte_item_select ON public.obra_passaporte_item FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras')));
CREATE POLICY obra_passaporte_item_insert ON public.obra_passaporte_item FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')));
CREATE POLICY obra_passaporte_item_update ON public.obra_passaporte_item FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()));
CREATE POLICY obra_passaporte_item_delete ON public.obra_passaporte_item FOR DELETE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')));
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.obra_passaporte_item
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();
CREATE TRIGGER zz_mesma_empresa_obra_id BEFORE INSERT OR UPDATE ON public.obra_passaporte_item
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('obra_id', 'obras', 'id');
REVOKE ALL ON public.obra_passaporte_item FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.obra_passaporte_item TO authenticated;
GRANT ALL ON public.obra_passaporte_item TO service_role;

ALTER TABLE public.obra_passaporte_foto ENABLE ROW LEVEL SECURITY;
CREATE POLICY obra_passaporte_foto_select ON public.obra_passaporte_foto FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras')));
CREATE POLICY obra_passaporte_foto_insert ON public.obra_passaporte_foto FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')));
CREATE POLICY obra_passaporte_foto_update ON public.obra_passaporte_foto FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()));
CREATE POLICY obra_passaporte_foto_delete ON public.obra_passaporte_foto FOR DELETE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')));
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.obra_passaporte_foto
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();
CREATE TRIGGER zz_mesma_empresa_obra_id BEFORE INSERT OR UPDATE ON public.obra_passaporte_foto
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('obra_id', 'obras', 'id');
REVOKE ALL ON public.obra_passaporte_foto FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.obra_passaporte_foto TO authenticated;
GRANT ALL ON public.obra_passaporte_foto TO service_role;

CREATE TRIGGER zz_mesma_empresa_ambiente_id BEFORE INSERT OR UPDATE ON public.obra_passaporte_item
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('ambiente_id', 'obra_passaporte_ambiente', 'id');
CREATE TRIGGER zz_mesma_empresa_ambiente_id BEFORE INSERT OR UPDATE ON public.obra_passaporte_foto
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('ambiente_id', 'obra_passaporte_ambiente', 'id');
CREATE TRIGGER zz_mesma_empresa_registro_id BEFORE INSERT OR UPDATE ON public.obra_passaporte_foto
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('registro_id', 'obra_registro', 'id');

-- empresa_id e obra_id não mudam depois de criados.
GRANT INSERT (obra_id, nome, pavimento, area_m2, observacoes, ordem),
      UPDATE (nome, pavimento, area_m2, observacoes, ordem)
  ON public.obra_passaporte_ambiente TO authenticated;
GRANT INSERT (obra_id, ambiente_id, tipo, titulo, onde, referencia, responsavel, contato, frequencia, vale_ate, ordem),
      UPDATE (titulo, onde, referencia, responsavel, contato, frequencia, vale_ate, ordem)
  ON public.obra_passaporte_item TO authenticated;
GRANT INSERT (obra_id, ambiente_id, registro_id, path, legenda, ordem), UPDATE (registro_id, path, legenda, ordem)
  ON public.obra_passaporte_foto TO authenticated;
