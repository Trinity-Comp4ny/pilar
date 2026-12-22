-- SPEC 195: antes de fechar. O que vai sumir atrás do reboco, do forro ou do piso ganha foto obrigatória.
-- O escritório pede, o Pilar Campo mostra ao mestre e cada foto tirada ali já entra no pedido certo.

CREATE TABLE public.obra_antes_fechar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  o_que text NOT NULL CHECK (btrim(o_que) <> '' AND length(o_que) <= 120),
  onde text CHECK (length(onde) <= 120),
  -- O que precisa aparecer nas fotos (tubulação, ponto elétrico, visão geral).
  mostrar text CHECK (length(mostrar) <= 300),
  fecha_em date,
  fotos_minimas smallint NOT NULL DEFAULT 3 CHECK (fotos_minimas BETWEEN 1 AND 12),
  fechado_em timestamptz,
  criado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  criado_em timestamptz NOT NULL DEFAULT now(),
  -- Alvo da chave composta: o registro só aponta para pedido da mesma obra.
  UNIQUE (id, obra_id)
);
CREATE INDEX obra_antes_fechar_obra ON public.obra_antes_fechar (obra_id, fecha_em);
CREATE INDEX obra_antes_fechar_empresa ON public.obra_antes_fechar (empresa_id);
CREATE INDEX obra_antes_fechar_criado_por ON public.obra_antes_fechar (criado_por);

ALTER TABLE public.obra_antes_fechar ENABLE ROW LEVEL SECURITY;
CREATE POLICY obra_antes_fechar_select ON public.obra_antes_fechar FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'viewer')));
CREATE POLICY obra_antes_fechar_insert ON public.obra_antes_fechar FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor'))
    AND EXISTS (SELECT 1 FROM public.obras o WHERE o.id = obra_id AND o.empresa_id = (SELECT public.get_user_empresa_id())));
CREATE POLICY obra_antes_fechar_update ON public.obra_antes_fechar FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id())
    AND EXISTS (SELECT 1 FROM public.obras o WHERE o.id = obra_id AND o.empresa_id = (SELECT public.get_user_empresa_id())));
CREATE POLICY obra_antes_fechar_delete ON public.obra_antes_fechar FOR DELETE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.user_has_feature('obras', 'editor')));
REVOKE ALL ON public.obra_antes_fechar FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.obra_antes_fechar TO authenticated;
GRANT ALL ON public.obra_antes_fechar TO service_role;

CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR UPDATE OR DELETE ON public.obra_antes_fechar
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();

ALTER TABLE public.obra_registro ADD COLUMN antes_fechar_id uuid;
-- Apagar o pedido não apaga a foto: o registro só perde o vínculo.
ALTER TABLE public.obra_registro ADD CONSTRAINT obra_registro_antes_fechar_fk
  FOREIGN KEY (antes_fechar_id, obra_id) REFERENCES public.obra_antes_fechar (id, obra_id)
  ON DELETE SET NULL (antes_fechar_id);
CREATE INDEX idx_obra_registro_antes_fechar ON public.obra_registro (antes_fechar_id, obra_id)
  WHERE antes_fechar_id IS NOT NULL;

-- Assinatura nova com o pedido no fim e valor padrão: a edge antiga continua funcionando até a nova subir.
DROP FUNCTION public._campo_criar_registro(text, uuid, date, text, text, integer, text[]);
CREATE FUNCTION public._campo_criar_registro(p_token text, p_client_id uuid, p_data date, p_texto text, p_audio_path text, p_audio_duracao_s integer, p_fotos text[], p_antes_fechar_id uuid DEFAULT NULL)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_acc    public.campo_accounts;
  v_texto  text := NULLIF(btrim(COALESCE(p_texto, '')), '');
  v_fotos  text[] := COALESCE(p_fotos, '{}');
  v_tipo   text;
  v_id     uuid;
  v_pedido uuid;
BEGIN
  v_acc := public._campo_verify_session_row(p_token);
  IF v_acc.id IS NULL OR v_acc.must_change_senha THEN
    RETURN json_build_object('ok', false, 'erro', 'Sessão inválida');
  END IF;

  IF p_data < current_date - 30 OR p_data > current_date + 1 THEN
    RETURN json_build_object('ok', false, 'erro', 'Data inválida');
  END IF;
  IF v_texto IS NULL AND p_audio_path IS NULL AND cardinality(v_fotos) = 0 THEN
    RETURN json_build_object('ok', false, 'erro', 'Registro vazio');
  END IF;
  IF p_audio_path IS NOT NULL AND v_acc.aceite_audio_em IS NULL THEN
    RETURN json_build_object('ok', false, 'erro', 'aceite_audio');
  END IF;

  -- Pedido apagado ou de outra obra não prende a fila do aparelho: a foto entra sem o vínculo.
  SELECT a.id INTO v_pedido FROM public.obra_antes_fechar a
   WHERE a.id = p_antes_fechar_id AND a.obra_id = v_acc.obra_id;

  v_tipo := CASE
    WHEN p_audio_path IS NOT NULL AND v_texto IS NULL AND cardinality(v_fotos) = 0 THEN 'audio'
    WHEN p_audio_path IS NULL AND v_texto IS NOT NULL AND cardinality(v_fotos) = 0 THEN 'texto'
    WHEN p_audio_path IS NULL AND v_texto IS NULL THEN 'foto'
    ELSE 'misto'
  END;

  INSERT INTO public.obra_registro (
    empresa_id, obra_id, client_id, autor_campo_account_id, autor_nome, data_registro,
    tipo, texto_bruto, audio_path, audio_duracao_s, fotos, antes_fechar_id, status
  )
  VALUES (
    v_acc.empresa_id, v_acc.obra_id, p_client_id, v_acc.id, v_acc.nome, p_data,
    v_tipo, v_texto, p_audio_path, p_audio_duracao_s, v_fotos, v_pedido,
    -- Só foto não tem o que organizar.
    CASE WHEN p_audio_path IS NULL AND v_texto IS NULL THEN 'pronto' ELSE 'enviado' END
  )
  ON CONFLICT (obra_id, client_id) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT id INTO v_id FROM public.obra_registro
     WHERE obra_id = v_acc.obra_id AND client_id = p_client_id;
    RETURN json_build_object('ok', true, 'registro_id', v_id, 'existente', true);
  END IF;

  RETURN json_build_object('ok', true, 'registro_id', v_id, 'existente', false);
END;
$function$;
REVOKE ALL ON FUNCTION public._campo_criar_registro(text, uuid, date, text, text, integer, text[], uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._campo_criar_registro(text, uuid, date, text, text, integer, text[], uuid) TO service_role;

-- O que o mestre ainda precisa fotografar na obra dele, o que fecha primeiro em cima.
CREATE FUNCTION public.campo_listar_antes_fechar(p_token text)
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_acc public.campo_accounts;
  v_rows json;
BEGIN
  v_acc := public._campo_verify_session_row(p_token);
  IF v_acc.id IS NULL OR v_acc.must_change_senha THEN
    RETURN json_build_object('ok', false, 'erro', 'Sessão inválida');
  END IF;
  SELECT COALESCE(json_agg(x ORDER BY x.fecha_em NULLS LAST, x.criado_em), '[]'::json) INTO v_rows
  FROM (
    SELECT a.id, a.o_que, a.onde, a.mostrar, a.fecha_em, a.fotos_minimas, a.criado_em,
           COALESCE((SELECT sum(cardinality(r.fotos)) FROM public.obra_registro r WHERE r.antes_fechar_id = a.id), 0)::int AS fotos
    FROM public.obra_antes_fechar a
    WHERE a.obra_id = v_acc.obra_id AND a.empresa_id = v_acc.empresa_id AND a.fechado_em IS NULL
    ORDER BY a.fecha_em NULLS LAST, a.criado_em
    LIMIT 50
  ) x;
  RETURN json_build_object('ok', true, 'pedidos', v_rows);
END;
$$;
REVOKE ALL ON FUNCTION public.campo_listar_antes_fechar(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.campo_listar_antes_fechar(text) TO anon, authenticated, service_role;
