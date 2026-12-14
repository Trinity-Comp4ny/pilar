BEGIN;

ALTER TABLE pilar_compras.solicitacoes ADD COLUMN aceite_portal_id uuid, ADD COLUMN aceite_portal_termos jsonb;
CREATE UNIQUE INDEX solicitacoes_aceite_portal ON pilar_compras.solicitacoes(aceite_portal_id)
WHERE aceite_portal_id IS NOT NULL;

CREATE FUNCTION pilar_compras.proteger_termos_aceite()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM pilar_compras.solicitacoes WHERE aceite_portal_id = OLD.id)
    AND (
      (NEW.id, NEW.empresa_id, NEW.obra_id, NEW.projeto_id, NEW.titulo, NEW.descricao, NEW.tipo, NEW.drive_url)
        IS DISTINCT FROM
      (OLD.id, OLD.empresa_id, OLD.obra_id, OLD.projeto_id, OLD.titulo, OLD.descricao, OLD.tipo, OLD.drive_url)
      OR (OLD.status <> 'pendente' AND NEW.status IS DISTINCT FROM OLD.status)
    )
  THEN
    RAISE EXCEPTION 'A solicitação de compra preserva os termos apresentados ao cliente';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION pilar_compras.proteger_termos_aceite() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER proteger_termos_aceite BEFORE UPDATE ON public.portal_entregas
FOR EACH ROW EXECUTE FUNCTION pilar_compras.proteger_termos_aceite();

CREATE OR REPLACE FUNCTION public.rpc_obra_solicitacao_compra(p_obra_id uuid, p_acao text, p_dados jsonb DEFAULT '{}')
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
  v_cotacao public.obra_cotacao%ROWTYPE;
  v_proposta public.obra_cotacao_proposta%ROWTYPE;
  v_termos jsonb;
  v_pode_autorizar boolean;
  v_responsavel_id uuid;
  v_responsavel_nome text;
  v_previsao date;
  v_referencia text;
  v_pode_receber boolean;
  v_cliente_id uuid;
  v_aceite public.portal_entregas%ROWTYPE;
  v_novo_aceite uuid;
  v_recebimento_id uuid;
  v_material_id uuid;
  v_material_anterior uuid;
  v_movimento_id uuid;
  v_entrada pilar_compras.recebimentos%ROWTYPE;
  v_quantidade numeric;
  v_total numeric;
  v_unidade text;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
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
  v_pode_autorizar := (v_usuario = ANY(v_gestao)) AND COALESCE(public.can_view_financeiro(), false);
  v_pode_receber := COALESCE(public.user_has_feature('obras', 'editor'), false)
    AND COALESCE(public.user_has_feature('obras_estoque', 'editor'), false);
  SELECT o.cliente_id INTO v_cliente_id FROM public.obras o
  WHERE o.id = p_obra_id AND o.empresa_id = v_empresa AND o.deleted_at IS NULL
    AND o.modelo_cobranca = 'administracao' AND o.visivel_portal = true;
  IF p_acao = 'listar' THEN
    RETURN jsonb_build_object(
      'pode_decidir', v_usuario = ANY(v_gestao),
      'pode_autorizar', v_pode_autorizar,
      'portal_disponivel', v_cliente_id IS NOT NULL,
      'pode_receber', v_pode_receber,
      'materiais', CASE WHEN v_pode_receber THEN COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', m.id, 'nome', m.nome, 'unidade', m.unidade) ORDER BY m.nome, m.id)
        FROM public.obra_material m WHERE m.empresa_id = v_empresa AND m.obra_id = p_obra_id AND m.deleted_at IS NULL
      ), '[]'::jsonb) ELSE '[]'::jsonb END,
      'responsaveis', CASE WHEN COALESCE(public.user_has_feature('obras', 'editor'), false) THEN COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome) ORDER BY p.nome, p.id)
        FROM public.profiles p
        WHERE p.empresa_id = v_empresa AND p.desativado_em IS NULL AND nullif(btrim(p.nome), '') IS NOT NULL
      ), '[]'::jsonb) ELSE '[]'::jsonb END,
      'pedidos', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', s.id, 'descricao', s.descricao, 'quantidade', s.quantidade,
            'unidade', s.unidade, 'necessidade_em', s.necessidade_em, 'status', s.status,
            'termos_compra', s.termos_compra,
            'gasto_autorizado_em', s.gasto_autorizado_em,
            'confirmacao_fornecedor', s.confirmacao_fornecedor,
            'situacao_aceite', CASE WHEN s.aceite_portal_id IS NOT NULL THEN
              CASE WHEN e.status = 'aprovado' AND (s.aceite_portal_termos IS DISTINCT FROM s.termos_compra
                OR e.respondido_cliente_id IS DISTINCT FROM v_cliente_id OR v_cliente_id IS NULL)
                THEN 'desatualizado' ELSE COALESCE(e.status, 'indisponivel') END
            END,
            'resposta_aceite', e.resposta_cliente,
            'quantidade_recebida', COALESCE(r.total, 0),
            'material_recebimento_id', r.material_id,
            'quantidade_pedida', COALESCE((s.termos_compra->>'quantidade')::numeric, s.quantidade),
            'unidade_recebimento', COALESCE(nullif(btrim(s.termos_compra->>'unidade'), ''), s.unidade),
            'motivo', (SELECT h.motivo FROM pilar_compras.historico h
              WHERE h.solicitacao_id = s.id ORDER BY h.id DESC LIMIT 1)
          ) ORDER BY s.criado_em DESC, s.id)
        FROM pilar_compras.solicitacoes s
        LEFT JOIN public.portal_entregas e ON e.id = s.aceite_portal_id
          AND e.empresa_id = v_empresa AND e.obra_id = p_obra_id
        LEFT JOIN LATERAL (
          SELECT sum(quantidade) AS total, min(obra_material_id::text) AS material_id
          FROM pilar_compras.recebimentos WHERE solicitacao_id = s.id
        ) r ON true
        WHERE s.empresa_id = v_empresa AND s.obra_id = p_obra_id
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

    IF p_acao = 'receber' THEN
      IF NOT v_pode_receber THEN
        RAISE EXCEPTION 'Sem permissão para registrar entrada no estoque' USING ERRCODE = '42501';
      END IF;
      IF v_pedido.confirmacao_fornecedor IS NULL THEN RAISE EXCEPTION 'Confirme o pedido antes de receber'; END IF;
      v_recebimento_id := (p_dados->>'recebimento_id')::uuid;
      v_material_id := (p_dados->>'material_id')::uuid;
      v_quantidade := (p_dados->>'quantidade')::numeric;
      v_previsao := (p_dados->>'data')::date;

      SELECT * INTO v_entrada FROM pilar_compras.recebimentos WHERE id = v_recebimento_id;
      IF FOUND THEN
        IF v_entrada.solicitacao_id = v_pedido.id AND v_entrada.recebido_por = v_usuario
          AND v_entrada.obra_material_id = v_material_id
          AND v_entrada.quantidade = v_quantidade AND v_entrada.data = v_previsao THEN
          RETURN jsonb_build_object('ok', true);
        END IF;
        RAISE EXCEPTION 'Identificador de recebimento indisponível';
      END IF;
      IF v_recebimento_id IS NULL OR v_quantidade IS NULL OR v_quantidade::text IN ('NaN', 'Infinity', '-Infinity')
        OR v_quantidade <= 0 OR v_quantidade <> round(v_quantidade, 3) THEN
        RAISE EXCEPTION 'Informe uma quantidade positiva com até três casas decimais';
      END IF;
      IF v_previsao IS NULL OR NOT isfinite(v_previsao) OR v_previsao > v_hoje THEN
        RAISE EXCEPTION 'Informe a data em que a entrega ocorreu';
      END IF;

      SELECT COALESCE(sum(quantidade), 0), min(obra_material_id::text)::uuid
      INTO v_total, v_material_anterior FROM pilar_compras.recebimentos WHERE solicitacao_id = v_pedido.id;
      IF v_total + v_quantidade > COALESCE((v_pedido.termos_compra->>'quantidade')::numeric, v_pedido.quantidade) THEN
        RAISE EXCEPTION 'A quantidade recebida supera o saldo do pedido';
      END IF;
      IF v_material_anterior IS NOT NULL AND v_material_id IS DISTINCT FROM v_material_anterior THEN
        RAISE EXCEPTION 'Use o mesmo material das entradas anteriores';
      END IF;

      v_unidade := COALESCE(nullif(btrim(v_pedido.termos_compra->>'unidade'), ''), v_pedido.unidade);
      PERFORM 1 FROM public.obra_material m
      WHERE m.id = v_material_id AND m.empresa_id = v_empresa AND m.obra_id = p_obra_id AND m.deleted_at IS NULL
        AND lower(btrim(m.unidade)) = lower(btrim(v_unidade))
      FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um material ativo da obra com a unidade do pedido'; END IF;

      INSERT INTO public.obra_material_mov (
        empresa_id, obra_id, obra_material_id, tipo, quantidade, data, observacoes, created_by
      ) VALUES (
        v_empresa, p_obra_id, v_material_id, 'entrada', v_quantidade, v_previsao,
        'Recebimento do pedido: ' || v_pedido.descricao, v_usuario
      ) RETURNING id INTO v_movimento_id;
      INSERT INTO pilar_compras.recebimentos (id, solicitacao_id, movimento_id, obra_material_id, quantidade, data, recebido_por)
      VALUES (v_recebimento_id, v_pedido.id, v_movimento_id, v_material_id, v_quantidade, v_previsao, v_usuario);
      v_proximo := v_pedido.status;
    ELSIF p_acao = 'confirmar_fornecedor' AND v_pedido.status = 'aprovado' THEN
      IF v_pedido.gasto_autorizado_em IS NULL OR v_pedido.termos_compra IS NULL THEN
        RAISE EXCEPTION 'Autorize o gasto antes de confirmar o pedido';
      END IF;
      v_responsavel_id := nullif(p_dados->>'responsavel_id', '')::uuid;
      v_previsao := nullif(p_dados->>'previsao_entrega', '')::date;
      v_referencia := nullif(btrim(p_dados->>'referencia'), '');

      IF v_pedido.confirmacao_fornecedor IS NOT NULL THEN
        IF v_pedido.confirmacao_fornecedor->>'responsavel_id' = v_responsavel_id::text
          AND (v_pedido.confirmacao_fornecedor->>'previsao_entrega')::date = v_previsao
          AND (v_pedido.confirmacao_fornecedor->>'referencia') IS NOT DISTINCT FROM v_referencia THEN
          RETURN jsonb_build_object('ok', true);
        END IF;
        RAISE EXCEPTION 'O pedido já foi confirmado com o fornecedor';
      END IF;

      SELECT p.nome INTO v_responsavel_nome FROM public.profiles p
      WHERE p.id = v_responsavel_id AND p.empresa_id = v_empresa
        AND p.desativado_em IS NULL AND nullif(btrim(p.nome), '') IS NOT NULL;
      IF NOT FOUND THEN RAISE EXCEPTION 'Selecione um responsável ativo da empresa'; END IF;
      IF v_previsao IS NULL OR NOT isfinite(v_previsao) THEN
        RAISE EXCEPTION 'Informe a previsão de entrega';
      END IF;
      IF length(v_referencia) > 120 THEN RAISE EXCEPTION 'A referência aceita até 120 caracteres'; END IF;

      UPDATE pilar_compras.solicitacoes SET confirmacao_fornecedor = jsonb_build_object(
        'confirmado_em', now(), 'confirmado_por', v_usuario, 'responsavel_id', v_responsavel_id,
        'responsavel_nome', v_responsavel_nome, 'previsao_entrega', v_previsao, 'referencia', v_referencia
      ) WHERE id = v_pedido.id;
      v_proximo := v_pedido.status;
    ELSIF p_acao IN ('vincular_cotacao', 'autorizar_gasto', 'enviar_ao_cliente') AND v_pedido.status = 'aprovado' THEN
      IF p_acao = 'autorizar_gasto' AND NOT v_pode_autorizar THEN
        RAISE EXCEPTION 'Sem permissão para autorizar o gasto' USING ERRCODE = '42501';
      END IF;

      IF v_pedido.gasto_autorizado_em IS NOT NULL THEN
        IF p_acao = 'autorizar_gasto' AND p_dados->'termos' = v_pedido.termos_compra THEN
          RETURN jsonb_build_object('ok', true);
        END IF;
        RAISE EXCEPTION 'O gasto desta solicitação já foi autorizado';
      END IF;

      SELECT * INTO v_aceite FROM public.portal_entregas
      WHERE id = v_pedido.aceite_portal_id AND empresa_id = v_empresa AND obra_id = p_obra_id
      FOR UPDATE;

      SELECT * INTO v_cotacao FROM public.obra_cotacao
      WHERE id = (CASE WHEN p_acao = 'vincular_cotacao' THEN p_dados->>'cotacao_id'
        ELSE v_pedido.termos_compra->>'cotacao_id' END)::uuid
        AND empresa_id = v_empresa AND obra_id = p_obra_id
        AND deleted_at IS NULL AND status = 'decidida' AND tipo = 'item'
      FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Escolha uma cotação de item com proposta vencedora nesta obra';
      END IF;

      SELECT * INTO v_proposta FROM public.obra_cotacao_proposta
      WHERE id = v_cotacao.proposta_vencedora_id AND cotacao_id = v_cotacao.id
        AND empresa_id = v_empresa AND deleted_at IS NULL
      FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Proposta vencedora indisponível'; END IF;

      v_termos := jsonb_build_object(
        'cotacao_id', v_cotacao.id, 'proposta_id', v_proposta.id,
        'descricao', v_cotacao.descricao, 'quantidade', v_cotacao.quantidade, 'unidade', v_cotacao.unidade,
        'fornecedor_id', v_proposta.fornecedor_id,
        'fornecedor', COALESCE(
          (SELECT f.nome FROM public.fornecedores f WHERE f.id = v_proposta.fornecedor_id
            AND f.empresa_id = v_empresa AND f.deleted_at IS NULL),
          v_proposta.fornecedor_nome
        ),
        'valor', v_proposta.valor, 'condicao_pagamento', v_proposta.condicao_pagamento,
        'prazo_entrega_dias', v_proposta.prazo_entrega_dias,
        'cotacao_atualizada_em', v_cotacao.updated_at, 'proposta_atualizada_em', v_proposta.updated_at
      );
      IF v_termos->>'fornecedor' IS NULL OR nullif(btrim(v_termos->>'fornecedor'), '') IS NULL THEN
        RAISE EXCEPTION 'Informe o fornecedor da proposta vencedora';
      END IF;

      IF p_acao = 'vincular_cotacao' THEN
        IF EXISTS (
          SELECT 1 FROM pilar_compras.solicitacoes
          WHERE termos_compra->>'cotacao_id' = v_cotacao.id::text AND id <> v_pedido.id
        ) THEN
          RAISE EXCEPTION 'A cotação já está vinculada a outra solicitação';
        END IF;
        IF v_aceite.status = 'pendente' AND v_termos IS DISTINCT FROM v_pedido.termos_compra THEN
          RAISE EXCEPTION 'Aguarde a resposta do cliente antes de alterar os termos enviados.';
        END IF;
        UPDATE pilar_compras.solicitacoes SET termos_compra = v_termos WHERE id = v_pedido.id;
      ELSIF p_acao = 'enviar_ao_cliente' THEN
        IF v_cliente_id IS NULL THEN RAISE EXCEPTION 'A obra precisa estar visível no Portal do Cliente'; END IF;
        IF v_termos IS DISTINCT FROM v_pedido.termos_compra THEN
          RAISE EXCEPTION 'Atualize o vínculo da cotação antes de enviar ao cliente';
        END IF;
        IF v_aceite.status = 'pendente' THEN RETURN jsonb_build_object('ok', true); END IF;
        IF v_aceite.status = 'aprovado' AND v_pedido.aceite_portal_termos = v_termos
          AND v_aceite.respondido_cliente_id = v_cliente_id THEN
          RETURN jsonb_build_object('ok', true);
        END IF;

        INSERT INTO public.portal_entregas (empresa_id, obra_id, titulo, descricao, tipo, status, created_by)
        VALUES (v_empresa, p_obra_id, 'Aprovação de compra: ' || v_pedido.descricao,
          concat_ws(E'\\n',
            'Item: ' || (v_termos->>'descricao'),
            'Fornecedor: ' || (v_termos->>'fornecedor'),
            'Quantidade: ' || COALESCE(v_termos->>'quantidade', v_pedido.quantidade::text)
              || ' ' || COALESCE(nullif(btrim(v_termos->>'unidade'), ''), v_pedido.unidade),
            'Valor: R$ ' || replace(to_char((v_termos->>'valor')::numeric, 'FM999999999999990.00'), '.', ','),
            CASE WHEN v_termos->>'condicao_pagamento' IS NOT NULL THEN 'Pagamento: ' || (v_termos->>'condicao_pagamento') END,
            CASE WHEN v_termos->>'prazo_entrega_dias' IS NOT NULL THEN 'Prazo: ' || (v_termos->>'prazo_entrega_dias') || ' dias' END
          ), 'aprovacao', 'pendente', v_usuario)
        RETURNING id INTO v_novo_aceite;
        UPDATE pilar_compras.solicitacoes
        SET aceite_portal_id = v_novo_aceite, aceite_portal_termos = v_termos
        WHERE id = v_pedido.id;
      ELSE
        IF v_termos IS DISTINCT FROM v_pedido.termos_compra OR v_termos IS DISTINCT FROM p_dados->'termos' THEN
          RAISE EXCEPTION 'A cotação mudou. Atualize o vínculo e reveja os termos antes de autorizar.';
        END IF;
        IF v_pedido.aceite_portal_id IS NOT NULL AND (
          v_cliente_id IS NULL OR v_aceite.status IS DISTINCT FROM 'aprovado'
          OR v_aceite.respondido_cliente_id IS DISTINCT FROM v_cliente_id
          OR v_pedido.aceite_portal_termos IS DISTINCT FROM v_termos
        ) THEN
          RAISE EXCEPTION 'Aguarde o aceite do cliente para os termos atuais da compra';
        END IF;
        UPDATE pilar_compras.solicitacoes SET gasto_autorizado_em = now() WHERE id = v_pedido.id;
      END IF;
      v_proximo := v_pedido.status;
    ELSIF p_acao = 'ajustar' AND v_pedido.status = 'devolvido' THEN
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
