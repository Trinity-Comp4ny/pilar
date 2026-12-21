-- Página pública da proposta: mostra o que está incluído (escopo, prazo, parcelas)
-- e deixa o cliente pedir ajuste em vez de só aceitar ou sumir.
BEGIN;

ALTER TABLE public.proposta_versoes
  ADD COLUMN ajuste_pedido text CHECK (ajuste_pedido IS NULL OR length(ajuste_pedido) BETWEEN 1 AND 2000),
  ADD COLUMN ajuste_pedido_em timestamptz;

-- Mesma assinatura da versão anterior (sem overload): só o retorno ganha campos.
CREATE OR REPLACE FUNCTION public.acessar_link_proposta(p_token uuid, p_acao text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v proposta_versoes%ROWTYPE;
  p propostas%ROWTYPE;
  v_estado text;
  v_empresa text;
  v_cliente text;
  v_disc jsonb;
BEGIN
  IF p_acao NOT IN ('abrir', 'aceitar') OR p_acao IS NULL THEN RETURN NULL; END IF;
  SELECT p0.* INTO p FROM propostas p0 JOIN proposta_versoes v0 ON v0.proposta_id = p0.id
    WHERE v0.link_token = p_token AND p0.deleted_at IS NULL AND v0.empresa_id = p0.empresa_id FOR UPDATE OF p0;
  IF NOT FOUND OR empresa_assinatura_suspensa(p.empresa_id) THEN RETURN NULL; END IF;
  SELECT * INTO v FROM proposta_versoes WHERE link_token = p_token;
  SELECT nome INTO v_empresa FROM empresas WHERE id = p.empresa_id;

  v_estado := CASE
    WHEN v.aceita_em IS NOT NULL THEN 'aceita'
    WHEN EXISTS (SELECT 1 FROM proposta_versoes x WHERE x.proposta_id = p.id AND x.numero > v.numero)
      THEN 'substituida'
    WHEN v.validade < (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN 'expirada'
    WHEN p.status IS DISTINCT FROM 'enviada' OR v.link_snapshot IS DISTINCT FROM proposta_link_digest(p.id)
      OR EXISTS (SELECT 1 FROM empresas e WHERE e.id = p.empresa_id AND e.leitura_desde IS NOT NULL)
      THEN 'encerrada'
    ELSE 'disponivel'
  END;

  IF p_acao = 'abrir' AND NOT EXISTS (SELECT 1 FROM empresas e WHERE e.id = p.empresa_id AND e.leitura_desde IS NOT NULL) THEN
    UPDATE proposta_versoes SET primeira_abertura_em = coalesce(primeira_abertura_em, now()),
      ultima_abertura_em = now() WHERE id = v.id;
  ELSIF v_estado = 'disponivel' THEN
    IF p.projeto_id IS NULL THEN
      UPDATE propostas SET status = 'aceita', updated_at = now() WHERE id = p.id;
    ELSE
      PERFORM portal_aprovar_proposta_atomica(p.id, p.projeto_id);
    END IF;
    UPDATE proposta_versoes SET aceita_em = now() WHERE id = v.id RETURNING aceita_em INTO v.aceita_em;
    v_estado := 'aceita';
  END IF;

  SELECT coalesce(
    (SELECT c.nome FROM clientes c WHERE c.id = p.cliente_id AND c.empresa_id = p.empresa_id),
    (SELECT l.nome FROM leads l WHERE l.id = p.lead_id AND l.empresa_id = p.empresa_id)
  ) INTO v_cliente;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'disciplina', d.disciplina, 'entregaveis', d.entregaveis, 'prazo_dias', d.prazo_dias,
      'revisoes', d.revisoes_incluidas, 'valor', d.valor_venda, 'parcela_pct', d.parcela_pct)
    ORDER BY d.posicao, d.created_at), '[]'::jsonb)
  INTO v_disc FROM proposta_disciplinas d WHERE d.proposta_id = p.id AND d.empresa_id = p.empresa_id;

  RETURN jsonb_build_object('empresa', v_empresa, 'numero', v.numero, 'estado', v_estado,
    'aceita_em', v.aceita_em, 'arquivo_path', v.arquivo_path,
    'titulo', p.titulo, 'codigo', p.codigo, 'cliente', v_cliente,
    'valor', v.valor_proposto, 'validade', v.validade, 'prazo_dias', p.prazo_estimado_dias,
    'condicoes_pagamento', v.condicoes_pagamento, 'disciplinas', v_disc,
    'ajuste_pedido_em', v.ajuste_pedido_em);
END;
$$;

-- O cliente pede ajuste pelo link: grava a mensagem na versão. Só enquanto a versão
-- está disponível para aceite; devolve o mesmo retorno do acesso.
CREATE FUNCTION public.pedir_ajuste_link_proposta(p_token uuid, p_mensagem text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_msg text := btrim(coalesce(p_mensagem, ''));
  v_atual jsonb;
BEGIN
  IF length(v_msg) NOT BETWEEN 1 AND 2000 THEN RETURN NULL; END IF;
  v_atual := public.acessar_link_proposta(p_token, 'abrir');
  IF v_atual IS NULL OR v_atual->>'estado' IS DISTINCT FROM 'disponivel' THEN RETURN v_atual; END IF;
  UPDATE proposta_versoes SET ajuste_pedido = v_msg, ajuste_pedido_em = now() WHERE link_token = p_token;
  RETURN public.acessar_link_proposta(p_token, 'abrir');
END;
$$;
REVOKE ALL ON FUNCTION public.pedir_ajuste_link_proposta(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pedir_ajuste_link_proposta(uuid, text) TO service_role;

COMMIT;
