-- O aditivo passa a levar os três dados que o cliente precisa para decidir (preço,
-- dias a mais e data limite), vai para o portal e registra a resposta com nome e data.
-- A decisão do cliente não lança cobrança: o escritório continua aprovando pela
-- rpc_confirmar_cobranca_aditivo.

ALTER TABLE public.escopos
  ADD COLUMN IF NOT EXISTS responder_ate date,
  ADD COLUMN IF NOT EXISTS enviado_cliente_em timestamptz,
  -- Texto que o cliente lê. A justificativa interna (inclusive a dos agentes, que
  -- cita despesas e margem) nunca vai para o portal.
  ADD COLUMN IF NOT EXISTS descricao_cliente text,
  ADD COLUMN IF NOT EXISTS motivo_cliente text,
  ADD COLUMN IF NOT EXISTS resposta_cliente text
    CONSTRAINT escopos_resposta_cliente_check CHECK (resposta_cliente IN ('aceito', 'recusado')),
  ADD COLUMN IF NOT EXISTS resposta_cliente_em timestamptz,
  ADD COLUMN IF NOT EXISTS resposta_cliente_nome text,
  ADD COLUMN IF NOT EXISTS resposta_cliente_comentario text,
  ADD COLUMN IF NOT EXISTS resposta_cliente_id uuid,
  ADD COLUMN IF NOT EXISTS resposta_cliente_ip inet,
  ADD COLUMN IF NOT EXISTS resposta_cliente_user_agent text;

-- Só leitura: essas colunas são escritas pelas RPCs abaixo (sem GRANT de UPDATE).
GRANT SELECT (
  responder_ate, enviado_cliente_em, descricao_cliente, motivo_cliente,
  resposta_cliente, resposta_cliente_em, resposta_cliente_nome, resposta_cliente_comentario
) ON public.escopos TO authenticated;

CREATE OR REPLACE VIEW public.escopos_safe
WITH (security_barrier = true) AS
SELECT
  e.id, e.empresa_id, e.projeto_id, e.descricao, e.tipo, e.status, e.horas_estimadas,
  e.impacto_prazo_dias, e.justificativa, e.aprovado_por, e.aprovado_em, e.created_by,
  e.updated_by, e.created_at, e.updated_at, e.deleted_at, e.adiado_ate,
  CASE WHEN public.can_view_financeiro() THEN e.custo_estimado END AS custo_estimado,
  CASE WHEN public.can_view_financeiro() THEN e.valor_aditivo END AS valor_aditivo,
  public.can_view_financeiro() AS pode_ver_valor,
  p.nome AS projeto_nome,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', i.id, 'escopo_id', i.escopo_id, 'descricao', i.descricao,
      'disciplina', i.disciplina, 'horas', i.horas, 'created_at', i.created_at,
      'custo', CASE WHEN public.can_view_financeiro() THEN i.custo END
    ) ORDER BY i.created_at)
    FROM public.escopo_itens i
    WHERE i.escopo_id = e.id
  ), '[]'::jsonb) AS escopo_itens,
  e.responder_ate, e.enviado_cliente_em, e.descricao_cliente, e.motivo_cliente,
  e.resposta_cliente, e.resposta_cliente_em, e.resposta_cliente_nome, e.resposta_cliente_comentario
FROM public.escopos e
LEFT JOIN public.projetos p ON p.id = e.projeto_id
WHERE e.empresa_id = public.get_user_empresa_id()
  AND public.user_has_feature('projetos'::text, 'viewer'::text);

-- Depois do envio, o que o cliente está decidindo não muda por baixo dele. Para
-- corrigir, o escritório envia de novo (o que zera a resposta).
CREATE FUNCTION public.tg_aditivo_enviado_imutavel()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND OLD.tipo = 'aditivo' AND OLD.enviado_cliente_em IS NOT NULL
    AND NEW.enviado_cliente_em IS NOT DISTINCT FROM OLD.enviado_cliente_em
    AND NEW.impacto_prazo_dias IS DISTINCT FROM OLD.impacto_prazo_dias THEN
    RAISE EXCEPTION 'Este aditivo já foi enviado ao cliente. Envie de novo para mudar o prazo.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_aditivo_enviado_imutavel() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tg_aditivo_enviado_imutavel BEFORE UPDATE OF impacto_prazo_dias ON public.escopos
  FOR EACH ROW EXECUTE FUNCTION public.tg_aditivo_enviado_imutavel();

CREATE FUNCTION public.rpc_enviar_aditivo_cliente(
  p_aditivo uuid, p_descricao text, p_motivo text, p_impacto_prazo_dias integer, p_responder_ate date
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_aditivo public.escopos%ROWTYPE;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_view_financeiro() OR NOT public.user_has_feature('projetos','editor') THEN
    RAISE EXCEPTION 'Sem acesso a aditivos' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_aditivo FROM public.escopos
    WHERE id = p_aditivo AND empresa_id = public.get_user_empresa_id() AND tipo = 'aditivo' AND deleted_at IS NULL
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aditivo não encontrado'; END IF;
  IF v_aditivo.status NOT IN ('rascunho', 'pendente_aprovacao') THEN
    RAISE EXCEPTION 'Este aditivo já foi decidido';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.projetos WHERE id = v_aditivo.projeto_id AND empresa_id = v_aditivo.empresa_id
      AND deleted_at IS NULL AND cliente_id IS NOT NULL
  ) THEN RAISE EXCEPTION 'Vincule um cliente ao projeto antes de enviar'; END IF;
  IF v_aditivo.valor_aditivo IS NULL OR v_aditivo.valor_aditivo <= 0 THEN
    RAISE EXCEPTION 'Informe o valor do aditivo antes de enviar';
  END IF;
  IF nullif(btrim(p_descricao), '') IS NULL OR length(p_descricao) > 250
      OR nullif(btrim(p_motivo), '') IS NULL OR length(p_motivo) > 4000 THEN
    RAISE EXCEPTION 'Informe o que o cliente vai ler';
  END IF;
  IF p_impacto_prazo_dias IS NULL OR p_impacto_prazo_dias NOT BETWEEN 0 AND 3650 THEN
    RAISE EXCEPTION 'Informe quantos dias o aditivo acrescenta ao prazo';
  END IF;
  IF p_responder_ate IS NULL OR p_responder_ate < v_hoje THEN
    RAISE EXCEPTION 'A data para responder precisa ser hoje ou depois';
  END IF;

  UPDATE public.escopos SET
    status = 'pendente_aprovacao', descricao_cliente = btrim(p_descricao), motivo_cliente = btrim(p_motivo),
    impacto_prazo_dias = p_impacto_prazo_dias, responder_ate = p_responder_ate, enviado_cliente_em = now(),
    resposta_cliente = NULL, resposta_cliente_em = NULL, resposta_cliente_nome = NULL,
    resposta_cliente_comentario = NULL, resposta_cliente_id = NULL, resposta_cliente_ip = NULL,
    resposta_cliente_user_agent = NULL, updated_by = auth.uid(), updated_at = now()
  WHERE id = p_aditivo;

  INSERT INTO public.projeto_registros (empresa_id, projeto_id, tipo, origem_id, autor_nome, detalhe, dados)
  VALUES (v_aditivo.empresa_id, v_aditivo.projeto_id, 'aditivo_enviado', p_aditivo,
    public.projeto_nome_ator(auth.uid()), btrim(p_descricao),
    jsonb_build_object('responder_ate', p_responder_ate, 'impacto_prazo_dias', p_impacto_prazo_dias));
END;
$$;
REVOKE ALL ON FUNCTION public.rpc_enviar_aditivo_cliente(uuid,text,text,integer,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_enviar_aditivo_cliente(uuid,text,text,integer,date) TO authenticated;

-- Sem p_projeto_id lista os aditivos de todos os projetos do cliente (início do portal).
CREATE FUNCTION public.portal_listar_aditivos(p_token text, p_projeto_id uuid DEFAULT NULL)
RETURNS TABLE (
  id uuid, projeto_nome text, descricao text, motivo text, valor numeric, impacto_prazo_dias integer, responder_ate date,
  status text, enviado_em timestamptz, resposta text, respondido_em timestamptz,
  respondido_por text, comentario text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_session json;
BEGIN
  v_session := public.portal_verify_session_readonly(p_token);
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  RETURN QUERY
    SELECT e.id, p.nome::text, e.descricao_cliente, e.motivo_cliente, e.valor_aditivo, coalesce(e.impacto_prazo_dias, 0),
      e.responder_ate, e.status::text, e.enviado_cliente_em, e.resposta_cliente, e.resposta_cliente_em,
      e.resposta_cliente_nome, e.resposta_cliente_comentario
    FROM public.escopos e
    JOIN public.projetos p ON p.id = e.projeto_id AND p.empresa_id = e.empresa_id AND p.deleted_at IS NULL
    WHERE (p_projeto_id IS NULL OR e.projeto_id = p_projeto_id) AND p.cliente_id = (v_session->>'cliente_id')::uuid
      AND e.tipo = 'aditivo' AND e.deleted_at IS NULL AND e.enviado_cliente_em IS NOT NULL
      AND e.status <> 'rascunho'
    ORDER BY e.enviado_cliente_em DESC, e.id;
END;
$$;

CREATE FUNCTION public.portal_responder_aditivo(
  p_token text, p_aditivo uuid, p_resposta text, p_nome text, p_enviado_em timestamptz, p_comentario text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_session json;
  v_cliente uuid;
  v_aditivo public.escopos%ROWTYPE;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
  v_ip text;
  v_ua text;
  v_titulo text;
BEGIN
  v_session := public.portal_verify_session_readonly(p_token);
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  v_cliente := (v_session->>'cliente_id')::uuid;
  IF p_resposta IS NULL OR p_resposta NOT IN ('aceito', 'recusado') THEN RAISE EXCEPTION 'Resposta inválida'; END IF;
  IF length(v_nome) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'Informe o seu nome completo'; END IF;
  IF length(coalesce(v_comentario, '')) > 2000 THEN RAISE EXCEPTION 'Comentário muito longo'; END IF;
  IF p_resposta = 'recusado' AND v_comentario IS NULL THEN RAISE EXCEPTION 'Explique por que está recusando'; END IF;

  SELECT e.* INTO v_aditivo FROM public.escopos e
    JOIN public.projetos p ON p.id = e.projeto_id AND p.empresa_id = e.empresa_id AND p.deleted_at IS NULL
    WHERE e.id = p_aditivo AND p.cliente_id = v_cliente AND e.tipo = 'aditivo' AND e.deleted_at IS NULL
    FOR UPDATE OF e;
  IF NOT FOUND OR v_aditivo.status <> 'pendente_aprovacao' OR v_aditivo.enviado_cliente_em IS NULL
      OR v_aditivo.resposta_cliente IS NOT NULL THEN
    RAISE EXCEPTION 'Aditivo não encontrado, já respondido, ou fora do seu acesso';
  END IF;
  -- O cliente responde o envio que leu: se o escritório reenviou, ele relê.
  IF p_enviado_em IS DISTINCT FROM v_aditivo.enviado_cliente_em THEN
    RAISE EXCEPTION 'O aditivo foi atualizado. Recarregue a página e confira antes de responder.';
  END IF;

  BEGIN
    v_ip := current_setting('request.headers', true)::json->>'x-real-ip';
    v_ua := current_setting('request.headers', true)::json->>'user-agent';
  EXCEPTION WHEN OTHERS THEN
    v_ip := NULL;
    v_ua := NULL;
  END;

  UPDATE public.escopos SET resposta_cliente = p_resposta, resposta_cliente_em = now(), resposta_cliente_nome = v_nome,
    resposta_cliente_comentario = v_comentario, resposta_cliente_id = v_cliente, resposta_cliente_ip = v_ip::inet,
    resposta_cliente_user_agent = v_ua, updated_at = now()
  WHERE id = p_aditivo;

  INSERT INTO public.projeto_registros (empresa_id, projeto_id, tipo, origem_id, autor_nome, detalhe, dados)
  VALUES (v_aditivo.empresa_id, v_aditivo.projeto_id, 'aditivo_resposta', p_aditivo, v_nome,
    v_aditivo.descricao_cliente, jsonb_strip_nulls(jsonb_build_object('resposta', p_resposta, 'comentario', v_comentario)));

  v_titulo := CASE p_resposta WHEN 'aceito' THEN 'Cliente aceitou o aditivo' ELSE 'Cliente recusou o aditivo' END;
  PERFORM public.notificar(
    v_aditivo.empresa_id, public._notif_ve_financeiro(v_aditivo.empresa_id),
    'aditivo_respondido', 'financeiro', 'high',
    v_titulo || ': ' || v_aditivo.descricao,
    v_nome || CASE p_resposta WHEN 'aceito' THEN ' aceitou. Aprove e registre a cobrança no projeto.'
      ELSE ' recusou: ' || v_comentario END,
    -- Referência no aditivo: duas respostas do mesmo projeto não se anulam na dedup.
    'aditivo', p_aditivo, '/projetos/' || v_aditivo.projeto_id || '#escopo'
  );
END;
$$;
REVOKE ALL ON FUNCTION public.portal_listar_aditivos(text,uuid),
  public.portal_responder_aditivo(text,uuid,text,text,timestamptz,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_listar_aditivos(text,uuid),
  public.portal_responder_aditivo(text,uuid,text,text,timestamptz,text) TO anon, authenticated, service_role;

-- Sem resposta e a data limite é amanhã, hoje ou já passou: avisa quem vê o
-- financeiro. Um aviso por envio e por referência (o aditivo).
CREATE FUNCTION public.notificar_aditivos_sem_resposta()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_total integer := 0;
  rec record;
BEGIN
  FOR rec IN
    SELECT e.id, e.empresa_id, e.projeto_id, e.descricao, e.responder_ate, e.enviado_cliente_em
    FROM public.escopos e
    WHERE e.tipo = 'aditivo' AND e.status = 'pendente_aprovacao' AND e.deleted_at IS NULL
      AND e.enviado_cliente_em IS NOT NULL AND e.resposta_cliente IS NULL AND e.responder_ate <= v_hoje + 1
      AND NOT EXISTS (
        SELECT 1 FROM public.notificacoes n WHERE n.tipo = 'aditivo_sem_resposta' AND n.referencia_id = e.id
          AND n.created_at >= e.enviado_cliente_em
      )
  LOOP
    v_total := v_total + public.notificar(
      rec.empresa_id, public._notif_ve_financeiro(rec.empresa_id),
      'aditivo_sem_resposta', 'financeiro', 'high',
      'Aditivo sem resposta do cliente: ' || rec.descricao,
      CASE WHEN rec.responder_ate < v_hoje THEN 'O prazo para responder venceu em ' ELSE 'O prazo para responder é ' END
        || to_char(rec.responder_ate, 'DD/MM/YYYY') || '.',
      'aditivo', rec.id, '/projetos/' || rec.projeto_id || '#escopo');
  END LOOP;
  RETURN v_total;
END;
$$;
REVOKE ALL ON FUNCTION public.notificar_aditivos_sem_resposta() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notificar_aditivos_sem_resposta() TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'aditivos-sem-resposta') THEN
    PERFORM cron.unschedule('aditivos-sem-resposta');
  END IF;
  -- 11h UTC = 8h em Brasília.
  PERFORM cron.schedule('aditivos-sem-resposta', '10 11 * * *', 'SELECT public.notificar_aditivos_sem_resposta();');
END;
$$;
