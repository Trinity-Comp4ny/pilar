BEGIN;

CREATE SCHEMA IF NOT EXISTS pilar_compras;
REVOKE ALL ON SCHEMA pilar_compras FROM PUBLIC, anon, authenticated;

CREATE TABLE pilar_compras.solicitacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  descricao text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 1 AND 300),
  quantidade numeric(14,3) NOT NULL CHECK (quantidade > 0),
  unidade text NOT NULL CHECK (length(btrim(unidade)) BETWEEN 1 AND 30),
  necessidade_em date,
  solicitante_id uuid NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'a_pedir' CHECK (status IN ('a_pedir', 'aguardando', 'aprovado', 'devolvido'))
);

CREATE INDEX solicitacoes_por_obra ON pilar_compras.solicitacoes (empresa_id, obra_id, criado_em DESC);
ALTER TABLE pilar_compras.solicitacoes ENABLE ROW LEVEL SECURITY;

CREATE TABLE pilar_compras.historico (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  solicitacao_id uuid NOT NULL REFERENCES pilar_compras.solicitacoes(id) ON DELETE CASCADE,
  acao text NOT NULL,
  autor_id uuid NOT NULL,
  motivo text,
  ocorrido_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX historico_por_solicitacao ON pilar_compras.historico (solicitacao_id, id);
ALTER TABLE pilar_compras.historico ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.rpc_obra_solicitacao_compra(p_obra_id uuid, p_acao text, p_dados jsonb DEFAULT '{}')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_usuario uuid := auth.uid();
  v_pedido pilar_compras.solicitacoes%ROWTYPE;
  v_gestao uuid[];
  v_proximo text;
  v_motivo text := nullif(btrim(p_dados->>'motivo'), '');
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL
    OR NOT COALESCE(public.user_has_feature('obras', 'viewer'), false)
    OR NOT COALESCE(public.user_has_feature('obras_cotacoes', 'viewer'), false)
    OR NOT EXISTS (
      SELECT 1 FROM public.obras o
      WHERE o.id = p_obra_id AND o.empresa_id = v_empresa AND o.deleted_at IS NULL
    ) THEN
    RAISE EXCEPTION 'Obra indisponível ou sem permissão' USING ERRCODE = '42501';
  END IF;

  v_gestao := public._notif_gestao(v_empresa);
  IF p_acao = 'listar' THEN
    RETURN jsonb_build_object(
      'pode_decidir', v_usuario = ANY(v_gestao),
      'pedidos', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', s.id, 'descricao', s.descricao, 'quantidade', s.quantidade,
            'unidade', s.unidade, 'necessidade_em', s.necessidade_em, 'status', s.status,
            'motivo', (SELECT h.motivo FROM pilar_compras.historico h
              WHERE h.solicitacao_id = s.id ORDER BY h.id DESC LIMIT 1)
          ) ORDER BY s.criado_em DESC, s.id)
        FROM pilar_compras.solicitacoes s WHERE s.empresa_id = v_empresa AND s.obra_id = p_obra_id
      ), '[]'::jsonb)
    );
  END IF;

  IF NOT COALESCE(public.user_has_feature('obras', 'editor'), false) THEN
    RAISE EXCEPTION 'Sem permissão para editar a obra' USING ERRCODE = '42501';
  END IF;

  IF p_acao = 'criar' THEN
    INSERT INTO pilar_compras.solicitacoes (
      id, empresa_id, obra_id, descricao, quantidade, unidade, necessidade_em, solicitante_id
    ) VALUES (
      (p_dados->>'id')::uuid, v_empresa, p_obra_id, btrim(p_dados->>'descricao'),
      (p_dados->>'quantidade')::numeric, btrim(p_dados->>'unidade'),
      nullif(p_dados->>'necessidade_em', '')::date, v_usuario
    ) ON CONFLICT (id) DO NOTHING RETURNING * INTO v_pedido;
    IF NOT FOUND THEN
      IF EXISTS (
        SELECT 1 FROM pilar_compras.solicitacoes
        WHERE id = (p_dados->>'id')::uuid AND empresa_id = v_empresa
          AND obra_id = p_obra_id AND solicitante_id = v_usuario
      ) THEN
        RETURN jsonb_build_object('ok', true);
      END IF;
      RAISE EXCEPTION 'Identificador de solicitação indisponível';
    END IF;
  ELSE
    SELECT * INTO v_pedido FROM pilar_compras.solicitacoes
    WHERE id = (p_dados->>'id')::uuid AND empresa_id = v_empresa AND obra_id = p_obra_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível'; END IF;

    IF p_acao = 'ajustar' AND v_pedido.status = 'devolvido' THEN
      UPDATE pilar_compras.solicitacoes SET
        descricao = btrim(p_dados->>'descricao'),
        quantidade = (p_dados->>'quantidade')::numeric,
        unidade = btrim(p_dados->>'unidade'),
        necessidade_em = nullif(p_dados->>'necessidade_em', '')::date
      WHERE id = v_pedido.id;
      v_proximo := 'a_pedir';
    ELSIF p_acao = 'enviar' AND v_pedido.status = 'a_pedir' THEN
      IF cardinality(v_gestao) = 0 THEN RAISE EXCEPTION 'A empresa precisa de um aprovador'; END IF;
      v_proximo := 'aguardando';
    ELSIF p_acao IN ('aprovar', 'devolver') AND v_pedido.status = 'aguardando' THEN
      IF NOT (v_usuario = ANY(v_gestao)) THEN
        RAISE EXCEPTION 'A decisão é reservada à gestão da empresa' USING ERRCODE = '42501';
      END IF;
      IF p_acao = 'devolver' AND (v_motivo IS NULL OR length(v_motivo) > 500) THEN
        RAISE EXCEPTION 'Informe o motivo da devolução (até 500 caracteres)';
      END IF;
      v_proximo := CASE WHEN p_acao = 'aprovar' THEN 'aprovado' ELSE 'devolvido' END;
    ELSE
      RAISE EXCEPTION 'A solicitação mudou. Atualize a lista antes de continuar.';
    END IF;

    UPDATE pilar_compras.solicitacoes SET status = v_proximo WHERE id = v_pedido.id;
  END IF;

  INSERT INTO pilar_compras.historico (solicitacao_id, acao, autor_id, motivo)
  VALUES (v_pedido.id, p_acao, v_usuario, CASE WHEN p_acao = 'devolver' THEN v_motivo END);

  IF p_acao = 'enviar' THEN
    PERFORM public.notificar(
      v_empresa, v_gestao, 'solicitacao_compra_pendente', 'obra', 'medium',
      'Solicitação de compra para aprovar', v_pedido.descricao,
      'obra_solicitacao_compra', v_pedido.id, '/obras/' || p_obra_id || '?tab=cotacoes&pedido=' || v_pedido.id
    );
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_obra_solicitacao_compra(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_obra_solicitacao_compra(uuid, text, jsonb) TO authenticated;

COMMIT;
