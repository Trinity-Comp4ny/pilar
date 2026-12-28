-- Uma linha de empresa só pode apontar para registros da mesma empresa.
-- A RLS confere o empresa_id da própria linha, não o do registro referenciado.

CREATE OR REPLACE FUNCTION public.tg_exigir_mesma_empresa()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
-- Argumentos: coluna da referência, tabela referenciada, chave referenciada.
DECLARE
  v_id text := to_jsonb(NEW) ->> TG_ARGV[0];
  v_dono uuid;
BEGIN
  IF v_id IS NULL OR NEW.empresa_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF v_id IS NOT DISTINCT FROM (to_jsonb(OLD) ->> TG_ARGV[0])
       AND NEW.empresa_id IS NOT DISTINCT FROM OLD.empresa_id THEN
      RETURN NEW;
    END IF;
  END IF;

  IF TG_ARGV[1] = 'projeto_disciplinas' THEN
    SELECT p.empresa_id INTO v_dono
      FROM public.projeto_disciplinas d
      JOIN public.projetos p ON p.id = d.projeto_id
     WHERE d.id = v_id::uuid;
  ELSE
    EXECUTE format('SELECT empresa_id FROM public.%I WHERE %I = %L', TG_ARGV[1], TG_ARGV[2], v_id)
      INTO v_dono;
  END IF;

  -- Referenciado sem empresa é registro global (modelos, categorias padrão).
  IF v_dono IS NOT NULL AND v_dono <> NEW.empresa_id THEN
    RAISE EXCEPTION 'Referência a registro de outra empresa (%.%)', TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.tg_exigir_mesma_empresa() FROM PUBLIC, anon, authenticated;

-- Aplica em toda FK de coluna única entre tabelas com empresa_id (e para projeto_disciplinas,
-- cujo dono vem do projeto). profiles fica de fora: ultra admin e quem mudou de empresa
-- aparecem como autor ou destinatário legítimo.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.relname AS filha, a.attname AS coluna, p.relname AS pai, k.attname AS chave
      FROM pg_constraint con
      JOIN pg_class c ON c.oid = con.conrelid AND c.relnamespace = 'public'::regnamespace
      JOIN pg_class p ON p.oid = con.confrelid AND p.relnamespace = 'public'::regnamespace
      JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = con.conkey[1]
      JOIN pg_attribute k ON k.attrelid = con.confrelid AND k.attnum = con.confkey[1]
     WHERE con.contype = 'f'
       AND array_length(con.conkey, 1) = 1
       AND c.relkind IN ('r', 'p') AND NOT c.relispartition
       AND a.attname <> 'empresa_id'
       AND p.relname NOT IN ('profiles', 'empresas')
       AND EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid = c.oid AND x.attname = 'empresa_id' AND NOT x.attisdropped)
       AND (p.relname = 'projeto_disciplinas'
            OR EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid = p.oid AND x.attname = 'empresa_id' AND NOT x.attisdropped))
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', 'zz_mesma_empresa_' || r.coluna, r.filha);
    -- O prefixo zz_ faz rodar depois dos triggers que preenchem a linha.
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa(%L, %L, %L)',
      'zz_mesma_empresa_' || r.coluna, r.filha, r.coluna, r.pai, r.chave);
  END LOOP;
END $$;

-- Senha e tokens do portal e do Campo só são gravados pelas funções do servidor.
-- SECURITY INVOKER de propósito: current_user é quem está gravando.
CREATE OR REPLACE FUNCTION public.tg_proteger_credencial_convidado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_col text;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  FOREACH v_col IN ARRAY ARRAY['senha_hash', 'token_sessao', 'convite_token_hash'] LOOP
    IF (to_jsonb(NEW) ->> v_col) IS NOT NULL
       AND (TG_OP = 'INSERT' OR (to_jsonb(NEW) ->> v_col) IS DISTINCT FROM (to_jsonb(OLD) ->> v_col)) THEN
      RAISE EXCEPTION 'Credencial de acesso só pode ser definida pelo convite' USING ERRCODE = '42501';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.tg_proteger_credencial_convidado() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_proteger_credencial ON public.cliente_portal_accounts;
CREATE TRIGGER zz_proteger_credencial BEFORE INSERT OR UPDATE ON public.cliente_portal_accounts
  FOR EACH ROW EXECUTE FUNCTION public.tg_proteger_credencial_convidado();
DROP TRIGGER IF EXISTS zz_proteger_credencial ON public.campo_accounts;
CREATE TRIGGER zz_proteger_credencial BEFORE INSERT OR UPDATE ON public.campo_accounts
  FOR EACH ROW EXECUTE FUNCTION public.tg_proteger_credencial_convidado();

-- Segunda camada: as funções de convidado conferem a empresa da sessão.

CREATE OR REPLACE FUNCTION public.portal_aprovar_entrega(p_token TEXT, p_entrega_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session JSON;
  v_cliente_id UUID;
  v_ok INTEGER;
  v_ip TEXT;
  v_ua TEXT;
BEGIN
  v_session := portal_verify_session_readonly(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida ou expirada';
  END IF;
  v_cliente_id := (v_session->>'cliente_id')::uuid;

  BEGIN
    v_ip := current_setting('request.headers', true)::json->>'x-real-ip';
    v_ua := current_setting('request.headers', true)::json->>'user-agent';
  EXCEPTION WHEN OTHERS THEN
    v_ip := NULL;
    v_ua := NULL;
  END;

  UPDATE portal_entregas e
  SET status = 'aprovado',
      respondido_cliente_id = v_cliente_id,
      respondido_em = NOW(),
      aprovado_ip = v_ip::inet,
      aprovado_user_agent = v_ua
  WHERE e.id = p_entrega_id
    AND e.status = 'pendente'
    AND e.empresa_id = (v_session->>'empresa_id')::uuid
    AND (
      EXISTS (SELECT 1 FROM projetos p WHERE p.id = e.projeto_id AND p.cliente_id = v_cliente_id)
      OR EXISTS (
        SELECT 1 FROM obras o
        WHERE o.id = e.obra_id AND o.cliente_id = v_cliente_id
          AND o.modelo_cobranca = 'administracao' AND o.visivel_portal = true AND o.deleted_at IS NULL
      )
    );

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  IF v_ok = 0 THEN
    RAISE EXCEPTION 'Entregável não encontrado, já respondido, ou fora do seu acesso';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_solicitar_revisao_entrega(
  p_token TEXT, p_entrega_id UUID, p_resposta TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session JSON;
  v_cliente_id UUID;
  v_ok INTEGER;
BEGIN
  IF p_resposta IS NULL OR btrim(p_resposta) = '' THEN
    RAISE EXCEPTION 'Descreva o que precisa ser revisado';
  END IF;

  v_session := portal_verify_session_readonly(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida ou expirada';
  END IF;
  v_cliente_id := (v_session->>'cliente_id')::uuid;

  UPDATE portal_entregas e
  SET status = 'revisao_solicitada',
      resposta_cliente = btrim(p_resposta),
      respondido_cliente_id = v_cliente_id,
      respondido_em = NOW()
  WHERE e.id = p_entrega_id
    AND e.status = 'pendente'
    AND e.empresa_id = (v_session->>'empresa_id')::uuid
    AND (
      EXISTS (SELECT 1 FROM projetos p WHERE p.id = e.projeto_id AND p.cliente_id = v_cliente_id)
      OR EXISTS (
        SELECT 1 FROM obras o
        WHERE o.id = e.obra_id AND o.cliente_id = v_cliente_id
          AND o.modelo_cobranca = 'administracao' AND o.visivel_portal = true AND o.deleted_at IS NULL
      )
    );

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  IF v_ok = 0 THEN
    RAISE EXCEPTION 'Entregável não encontrado, já respondido, ou fora do seu acesso';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_listar_entregas(p_token text, p_projeto_id uuid)
 RETURNS TABLE(id uuid, empresa_id uuid, projeto_id uuid, titulo text, descricao text, tipo text, status text, drive_url text, projeto_disciplina_id uuid, disciplina_nome text, resposta_cliente text, respondido_em timestamp with time zone, aprovado_ip inet, aprovado_user_agent text, created_by uuid, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_session JSON;
  v_cliente_id UUID;
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida ou expirada';
  END IF;
  v_cliente_id := (v_session->>'cliente_id')::uuid;

  RETURN QUERY
  SELECT
    e.id, e.empresa_id, e.projeto_id, e.titulo, e.descricao, e.tipo, e.status, e.drive_url,
    e.projeto_disciplina_id, pd.nome AS disciplina_nome, e.resposta_cliente, e.respondido_em,
    NULL::inet, NULL::text, e.created_by, e.created_at, e.updated_at
  FROM portal_entregas e
  JOIN projetos p ON p.id = e.projeto_id
  LEFT JOIN projeto_disciplinas pd ON pd.id = e.projeto_disciplina_id
  WHERE e.projeto_id = p_projeto_id
    AND e.empresa_id = (v_session->>'empresa_id')::uuid
    AND p.empresa_id = e.empresa_id
    AND p.cliente_id = v_cliente_id
  ORDER BY e.created_at ASC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.portal_listar_solicitacoes(p_token text, p_projeto_id uuid DEFAULT NULL::uuid, p_obra_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, projeto_id uuid, projeto_nome text, obra_id uuid, obra_nome text, titulo text, descricao text, tipo text, status text, drive_url text, projeto_disciplina_id uuid, disciplina_nome text, resposta_cliente text, respondido_em timestamp with time zone, aprovado_ip inet, aprovado_user_agent text, created_at timestamp with time zone, numero_revisao integer, revisao_anterior_id uuid, respondido_por text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_session JSON;
  v_cliente_id UUID;
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida ou expirada';
  END IF;
  v_cliente_id := (v_session->>'cliente_id')::uuid;

  RETURN QUERY
  SELECT
    e.id, e.projeto_id, p.nome, e.obra_id, o.nome, e.titulo, e.descricao, e.tipo, e.status,
    e.drive_url, e.projeto_disciplina_id, pd.nome, e.resposta_cliente, e.respondido_em,
    NULL::inet, NULL::text, e.created_at,
    e.numero_revisao, e.revisao_anterior_id, respondente.nome
  FROM portal_entregas e
  LEFT JOIN projetos p ON p.id = e.projeto_id
  LEFT JOIN obras o ON o.id = e.obra_id
  LEFT JOIN public.clientes respondente ON respondente.id = e.respondido_cliente_id AND respondente.empresa_id = e.empresa_id
  LEFT JOIN projeto_disciplinas pd ON pd.id = e.projeto_disciplina_id
  WHERE (
      (e.projeto_id IS NOT NULL AND p.cliente_id = v_cliente_id AND p.deleted_at IS NULL)
      OR (
        e.obra_id IS NOT NULL
        AND o.cliente_id = v_cliente_id
        AND o.modelo_cobranca = 'administracao'
        AND o.visivel_portal = true
        AND o.deleted_at IS NULL
      )
    )
    AND e.empresa_id = (v_session->>'empresa_id')::uuid
    AND (p_projeto_id IS NULL OR e.projeto_id = p_projeto_id)
    AND (p_obra_id IS NULL OR e.obra_id = p_obra_id)
  ORDER BY e.created_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.portal_listar_aditivos(p_token text, p_projeto_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, projeto_nome text, descricao text, motivo text, valor numeric, impacto_prazo_dias integer, responder_ate date, status text, enviado_em timestamp with time zone, resposta text, respondido_em timestamp with time zone, respondido_por text, comentario text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_session json;
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  RETURN QUERY
    SELECT e.id, p.nome::text, e.descricao_cliente, e.motivo_cliente, e.valor_aditivo, coalesce(e.impacto_prazo_dias, 0),
      e.responder_ate, e.status::text, e.enviado_cliente_em, e.resposta_cliente, e.resposta_cliente_em,
      e.resposta_cliente_nome, e.resposta_cliente_comentario
    FROM public.escopos e
    JOIN public.projetos p ON p.id = e.projeto_id AND p.empresa_id = e.empresa_id AND p.deleted_at IS NULL
    WHERE (p_projeto_id IS NULL OR e.projeto_id = p_projeto_id) AND p.cliente_id = (v_session->>'cliente_id')::uuid
      AND e.empresa_id = (v_session->>'empresa_id')::uuid
      AND e.tipo = 'aditivo' AND e.deleted_at IS NULL AND e.enviado_cliente_em IS NOT NULL
      AND e.status <> 'rascunho'
    ORDER BY e.enviado_cliente_em DESC, e.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.portal_responder_aditivo(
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
    WHERE e.id = p_aditivo AND p.cliente_id = v_cliente AND e.empresa_id = (v_session->>'empresa_id')::uuid AND e.tipo = 'aditivo' AND e.deleted_at IS NULL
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

CREATE OR REPLACE FUNCTION public.campo_listar_registros(p_token text, p_limite integer DEFAULT 60)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_acc  public.campo_accounts;
  v_rows json;
BEGIN
  v_acc := public._campo_verify_session_row(p_token);
  IF v_acc.id IS NULL THEN
    RETURN json_build_object('ok', false, 'erro', 'Sessão inválida');
  END IF;

  SELECT COALESCE(json_agg(r ORDER BY r.data_registro DESC, r.criado_em DESC), '[]'::json) INTO v_rows
  FROM (
    SELECT g.id, g.client_id, g.data_registro, g.tipo, g.status, g.autor_nome, g.criado_em, g.erro,
           COALESCE(g.texto_organizado, g.texto_bruto) AS texto,
           g.extraido, g.audio_duracao_s,
           (g.audio_path IS NOT NULL) AS tem_audio,
           cardinality(g.fotos) AS fotos,
           (g.autor_campo_account_id = v_acc.id) AS meu
    FROM public.obra_registro g
    WHERE g.obra_id = v_acc.obra_id
      AND g.empresa_id = v_acc.empresa_id
    ORDER BY g.data_registro DESC, g.criado_em DESC
    LIMIT greatest(1, least(p_limite, 120))
  ) r;

  RETURN json_build_object('ok', true, 'registros', v_rows, 'aceitou_audio', v_acc.aceite_audio_em IS NOT NULL);
END;
$$;
