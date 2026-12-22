-- SPEC 199: "Ver como o cliente". O escritório abre o portal de um cliente em somente leitura.
--
-- A prévia é uma sessão própria, de 30 minutos, que não é a conta de ninguém. Só as funções de
-- LEITURA do portal a aceitam (portal_sessao_leitura). As que gravam continuam em
-- portal_verify_session_readonly, que só conhece conta de cliente: função nova que grave recusa a
-- prévia sem precisar lembrar dela.

CREATE TABLE seguranca.portal_previas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  criada_por uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  criada_em timestamptz NOT NULL DEFAULT now(),
  expira_em timestamptz NOT NULL
);
COMMENT ON TABLE seguranca.portal_previas IS
  'SPEC 199: quem do escritório viu o portal como qual cliente, e quando. Guarda só o hash do token.';
CREATE INDEX idx_portal_previas_empresa ON seguranca.portal_previas(empresa_id, criada_em DESC);
CREATE INDEX idx_portal_previas_cliente ON seguranca.portal_previas(cliente_id);
CREATE INDEX idx_portal_previas_criada_por ON seguranca.portal_previas(criada_por);
ALTER TABLE seguranca.portal_previas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seguranca.portal_previas FROM PUBLIC, anon, authenticated;

-- Mesma regra de quem gerencia acessos ao portal, mais a de dinheiro: o portal mostra parcelas e a
-- conta da obra, então quem não vê o financeiro no app também não vê por aqui.
CREATE FUNCTION public.portal_iniciar_previa(p_cliente_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid;
  v_token text;
BEGIN
  IF seguranca.eh_app_externo()
     OR NOT public.user_has_feature('portal_cliente', 'editor')
     OR NOT public.has_role(VARIADIC ARRAY['admin'::public.user_role, 'owner'::public.user_role, 'coordenador'::public.user_role])
     OR NOT public.can_view_financeiro() THEN
    RAISE EXCEPTION 'Sem permissão para ver o portal como o cliente' USING ERRCODE = '42501';
  END IF;

  SELECT c.empresa_id INTO v_empresa FROM public.clientes c
   WHERE c.id = p_cliente_id AND c.empresa_id = public.get_user_empresa_id();
  IF v_empresa IS NULL THEN
    RAISE EXCEPTION 'Cliente não encontrado' USING ERRCODE = 'P0002';
  END IF;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  INSERT INTO seguranca.portal_previas (empresa_id, cliente_id, criada_por, token_hash, expira_em)
  VALUES (v_empresa, p_cliente_id, auth.uid(), encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '30 minutes');
  RETURN v_token;
END;
$$;
REVOKE ALL ON FUNCTION public.portal_iniciar_previa(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.portal_iniciar_previa(uuid) TO authenticated;

-- Sessão que pode LER o portal: a conta do cliente ou uma prévia válida. Nunca use em função que grava.
CREATE FUNCTION public.portal_sessao_leitura(p_token text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_conta json;
BEGIN
  v_conta := public.portal_verify_session_readonly(p_token);
  IF v_conta IS NOT NULL OR p_token IS NULL OR p_token = '' THEN
    RETURN v_conta;
  END IF;

  -- Quem abriu a prévia precisa continuar na empresa (ultra admin entra na empresa sem ser dela).
  RETURN (
    SELECT json_build_object(
      'id', v.id, 'cliente_id', v.cliente_id, 'empresa_id', v.empresa_id,
      'nome', c.nome, 'email', NULL, 'must_change_password', false, 'previa', true)
    FROM seguranca.portal_previas v
    JOIN public.clientes c ON c.id = v.cliente_id AND c.empresa_id = v.empresa_id
    JOIN public.profiles p ON p.id = v.criada_por
      AND (p.empresa_id = v.empresa_id OR p.role = 'ultra_admin')
    WHERE v.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
      AND v.expira_em > now());
END;
$$;
REVOKE ALL ON FUNCTION public.portal_sessao_leitura(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_sessao_leitura(text) TO anon, authenticated, service_role;

-- As leituras do portal, iguais às anteriores, trocando só quem valida a sessão.
CREATE OR REPLACE FUNCTION public.get_cliente_obras(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_session    json;
  v_cliente_id uuid;
  v_empresa_id uuid;
  v_result     json;
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida';
  END IF;
  v_cliente_id := (v_session ->> 'cliente_id')::uuid;
  v_empresa_id := (v_session ->> 'empresa_id')::uuid;

  SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.nome), '[]'::json)
  INTO v_result
  FROM (
    SELECT
      o.id,
      o.nome,
      o.status,
      o.data_inicio_prevista,
      o.data_fim_prevista,
      -- avanço determinístico: tarefas concluídas / total (espelha calcularAvanco)
      COALESCE((
        SELECT round(100.0 * count(*) FILTER (WHERE tf.status = 'concluida') / NULLIF(count(*), 0))
        FROM public.tarefas tf
        WHERE tf.obra_id = o.id
      ), 0)::int AS avanco_pct
    FROM public.obras o
    WHERE o.cliente_id = v_cliente_id
      AND o.empresa_id = v_empresa_id
      AND o.modelo_cobranca = 'administracao'
      AND o.visivel_portal = true
      AND o.deleted_at IS NULL
  ) t;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_cliente_obra_detail(p_token text, p_obra_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_session      json;
  v_cliente_id   uuid;
  v_empresa_id   uuid;
  v_obra         RECORD;
  v_frentes      json;
  v_aportes      json;
  v_despesas     json;
  v_total_aporte numeric(14,2);
  v_total_gasto  numeric(14,2);
  v_diario       json;
  v_registros    json;
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida';
  END IF;
  v_cliente_id := (v_session ->> 'cliente_id')::uuid;
  v_empresa_id := (v_session ->> 'empresa_id')::uuid;

  -- Gate fatal contra vazamento de margem: só administração, do cliente, visível.
  SELECT o.* INTO v_obra
  FROM public.obras o
  WHERE o.id = p_obra_id
    AND o.cliente_id = v_cliente_id
    AND o.empresa_id = v_empresa_id
    AND o.modelo_cobranca = 'administracao'
    AND o.visivel_portal = true
    AND o.deleted_at IS NULL;

  IF v_obra.id IS NULL THEN
    RAISE EXCEPTION 'Obra não encontrada';
  END IF;

  -- Etapas (na ordem das fases) com as tarefas dos seus serviços (dados crus;
  -- estado/span/avanço calculados no front por src/lib/obras.ts).
  SELECT COALESCE(json_agg(f ORDER BY f.fase_ordem, f.ordem, f.nome), '[]'::json)
  INTO v_frentes
  FROM (
    SELECT
      fr.id,
      fr.nome,
      fr.ordem,
      COALESCE(fa.ordem, 0) AS fase_ordem,
      fr.data_inicio,
      fr.data_fim,
      COALESCE((
        SELECT json_agg(json_build_object(
                 'status', tf.status,
                 'data_inicio', tf.data_inicio,
                 'prazo', tf.prazo
               ) ORDER BY tf.created_at)
        FROM public.tarefas tf
        WHERE tf.obra_frente_id = fr.id
           OR tf.obra_frente_id IN (
                SELECT s.id FROM public.obra_frente s WHERE s.parent_id = fr.id
              )
      ), '[]'::json) AS tarefas
    FROM public.obra_frente fr
    LEFT JOIN public.obra_frente fa ON fa.id = fr.parent_id
    WHERE fr.obra_id = v_obra.id
      AND fr.nivel = 'etapa'
  ) f;

  -- Aportes: sempre visíveis (é o dinheiro que o cliente colocou).
  SELECT COALESCE(json_agg(a ORDER BY a.data, a.descricao), '[]'::json), COALESCE(sum(a.valor), 0)
  INTO v_aportes, v_total_aporte
  FROM (
    SELECT l.data, l.descricao, l.valor
    FROM public.obra_conta_lancamento l
    WHERE l.obra_id = v_obra.id AND l.tipo = 'aporte' AND l.deleted_at IS NULL
  ) a;

  -- Despesas: SÓ confirmadas para o portal. Nunca pago_por nem status interno.
  SELECT COALESCE(json_agg(d ORDER BY d.data, d.descricao), '[]'::json), COALESCE(sum(d.valor), 0)
  INTO v_despesas, v_total_gasto
  FROM (
    SELECT l.data, l.descricao, l.valor, fr.nome AS frente_nome, l.comprovante_url
    FROM public.obra_conta_lancamento l
    LEFT JOIN public.obra_frente fr ON fr.id = l.obra_frente_id
    WHERE l.obra_id = v_obra.id
      AND l.tipo = 'despesa'
      AND l.confirmada_portal = true
      AND l.deleted_at IS NULL
  ) d;

  -- Diário (spec 087): últimos 30 dias, resumo curado. `id`/`path` da foto vão
  -- pro front resolver a URL assinada via edge function própria (o portal não
  -- tem sessão Supabase autenticada pra chamar storage.createSignedUrls direto).
  SELECT COALESCE(json_agg(d ORDER BY d.data DESC), '[]'::json)
  INTO v_diario
  FROM (
    SELECT
      r.id,
      r.data,
      r.clima,
      r.atividades,
      COALESCE((
        SELECT json_agg(json_build_object('id', f.id, 'path', f.path))
        FROM public.obra_rdo_foto f
        WHERE f.rdo_id = r.id
      ), '[]'::json) AS fotos
    FROM public.obra_rdo r
    WHERE r.obra_id = v_obra.id
    ORDER BY r.data DESC
    LIMIT 30
  ) d;

  -- Registros da equipe (SPEC 135, fase C): só os que o gestor liberou ("Mostrar ao cliente") e que a
  -- IA já organizou, dos últimos 30 dias. Texto e quantas fotos. Nunca áudio, autor, extraído
  -- (efetivo, pendência, problema) nem o caminho das fotos: quem assina a foto é a edge
  -- portal-obra-fotos, que revalida o registro contra a sessão.
  SELECT COALESCE(json_agg(g ORDER BY g.data DESC, g.criado_em DESC), '[]'::json)
  INTO v_registros
  FROM (
    SELECT
      r.id,
      r.data_registro AS data,
      COALESCE(NULLIF(btrim(r.texto_organizado), ''), NULLIF(btrim(r.texto_bruto), '')) AS texto,
      cardinality(r.fotos) AS num_fotos,
      r.criado_em
    FROM public.obra_registro r
    WHERE r.obra_id = v_obra.id
      AND r.empresa_id = v_empresa_id
      AND r.visivel_cliente = true
      AND r.status = 'pronto'
      AND r.data_registro >= current_date - 30
    ORDER BY r.data_registro DESC, r.criado_em DESC
    LIMIT 60
  ) g;

  RETURN json_build_object(
    'obra_id', v_obra.id,
    'nome', v_obra.nome,
    'status', v_obra.status,
    'data_inicio_prevista', v_obra.data_inicio_prevista,
    'data_fim_prevista', v_obra.data_fim_prevista,
    'taxa_administracao_pct', v_obra.taxa_administracao_pct,
    'frentes', v_frentes,
    'conta', json_build_object(
      'total_aportado', v_total_aporte,
      'total_gasto', v_total_gasto,
      'saldo', v_total_aporte - v_total_gasto,
      'taxa_administracao_valor', round(v_total_gasto * v_obra.taxa_administracao_pct / 100, 2),
      'aportes', v_aportes,
      'despesas', v_despesas
    ),
    'diario', v_diario,
    'registros', v_registros
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_cliente_obra_orcamento(p_token text, p_obra_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_session     json;
  v_cliente_id  uuid;
  v_empresa_id  uuid;
  v_obra_id     uuid;
  v_linhas      json;
  v_sem_frente  numeric(14,2);
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida';
  END IF;
  v_cliente_id := (v_session ->> 'cliente_id')::uuid;
  v_empresa_id := (v_session ->> 'empresa_id')::uuid;

  SELECT o.id INTO v_obra_id
  FROM public.obras o
  WHERE o.id = p_obra_id
    AND o.cliente_id = v_cliente_id
    AND o.empresa_id = v_empresa_id
    AND o.modelo_cobranca = 'administracao'
    AND o.visivel_portal = true
    AND o.deleted_at IS NULL;

  IF v_obra_id IS NULL THEN
    RAISE EXCEPTION 'Obra não encontrada';
  END IF;

  SELECT COALESCE(json_agg(json_build_object(
           'id', fr.id,
           'parent_id', fr.parent_id,
           'nivel', fr.nivel,
           'nome', fr.nome,
           'ordem', fr.ordem,
           'previsto', COALESCE(oe.valor_previsto, 0),
           'realizado', COALESCE(d.total, 0)
         ) ORDER BY fr.ordem, fr.nome), '[]'::json)
  INTO v_linhas
  FROM public.obra_frente fr
  LEFT JOIN public.obra_orcamento_etapa oe
    ON oe.obra_frente_id = fr.id AND oe.obra_id = fr.obra_id
  LEFT JOIN LATERAL (
    SELECT sum(l.valor) AS total
    FROM public.obra_conta_lancamento l
    WHERE l.obra_frente_id = fr.id
      AND l.tipo = 'despesa'
      AND l.confirmada_portal = true
      AND l.deleted_at IS NULL
  ) d ON true
  WHERE fr.obra_id = v_obra_id;

  SELECT COALESCE(sum(l.valor), 0) INTO v_sem_frente
  FROM public.obra_conta_lancamento l
  WHERE l.obra_id = v_obra_id
    AND l.obra_frente_id IS NULL
    AND l.tipo = 'despesa'
    AND l.confirmada_portal = true
    AND l.deleted_at IS NULL;

  RETURN json_build_object('linhas', v_linhas, 'sem_frente', v_sem_frente);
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
      AND e.tipo = 'aditivo' AND e.deleted_at IS NULL AND e.enviado_cliente_em IS NOT NULL
      AND e.status <> 'rascunho'
    ORDER BY e.enviado_cliente_em DESC, e.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.portal_listar_atualizacoes(p_token text, p_projeto_id uuid)
 RETURNS TABLE(id uuid, texto text, publicada_em timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_session json := public.portal_sessao_leitura(p_token);
BEGIN
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  RETURN QUERY
    SELECT a.id, a.texto, a.publicada_em
    FROM public.projeto_atualizacoes a
    JOIN public.projetos p ON p.id = a.projeto_id AND p.empresa_id = a.empresa_id AND p.deleted_at IS NULL
    WHERE a.projeto_id = p_projeto_id AND p.cliente_id = (v_session->>'cliente_id')::uuid
      AND p.empresa_id = (v_session->>'empresa_id')::uuid
      AND a.publicada_em IS NOT NULL AND a.retirada_em IS NULL
    ORDER BY a.publicada_em DESC, a.id
    LIMIT 20;
END;
$function$;

CREATE OR REPLACE FUNCTION public.portal_listar_documentos(p_token text, p_projeto_id uuid)
 RETURNS TABLE(id uuid, codigo text, titulo text, disciplina text, revisao text, url text, liberada_em timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_session json := public.portal_sessao_leitura(p_token);
BEGIN
  IF v_session IS NULL THEN RAISE EXCEPTION 'Sessão inválida ou expirada'; END IF;
  RETURN QUERY
    SELECT d.id, d.codigo, d.titulo, pd.nome, x.revisao, x.url, x.decidida_em
    FROM public.documentos d
    JOIN public.documento_versoes x ON x.documento_id = d.id AND x.situacao = 'liberada'
    JOIN public.projetos p ON p.id = d.projeto_id AND p.empresa_id = d.empresa_id AND p.deleted_at IS NULL
    LEFT JOIN public.projeto_disciplinas pd ON pd.id = d.disciplina_id
    WHERE d.projeto_id = p_projeto_id AND d.para_cliente AND p.cliente_id = (v_session->>'cliente_id')::uuid
      AND p.empresa_id = (v_session->>'empresa_id')::uuid
    ORDER BY d.codigo;
END;
$function$;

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
    AND p.cliente_id = v_cliente_id
  ORDER BY e.created_at ASC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.portal_listar_mensagens(p_token text, p_projeto_id uuid DEFAULT NULL::uuid, p_obra_id uuid DEFAULT NULL::uuid, p_entrega_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, autor_tipo text, autor_nome text, texto text, created_at timestamp with time zone, lida_pelo_cliente_em timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_session json;
  v_cliente uuid;
  v_empresa uuid;
  v_esc record;
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida ou expirada';
  END IF;
  v_cliente := (v_session ->> 'cliente_id')::uuid;
  v_empresa := (v_session ->> 'empresa_id')::uuid;

  SELECT * INTO v_esc FROM _portal_msg_escopo(v_cliente, v_empresa, p_projeto_id, p_obra_id, p_entrega_id);

  RETURN QUERY
  SELECT m.id, m.autor_tipo, m.autor_nome, m.texto, m.created_at, m.lida_pelo_cliente_em
  FROM (
    SELECT * FROM portal_mensagens pm
    WHERE pm.empresa_id = v_empresa
      AND pm.interna = false
      AND pm.projeto_id IS NOT DISTINCT FROM v_esc.projeto_id
      AND pm.obra_id IS NOT DISTINCT FROM v_esc.obra_id
      AND pm.entrega_id IS NOT DISTINCT FROM v_esc.entrega_id
    ORDER BY pm.created_at DESC
    LIMIT 200
  ) m
  ORDER BY m.created_at ASC;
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
    AND (p_projeto_id IS NULL OR e.projeto_id = p_projeto_id)
    AND (p_obra_id IS NULL OR e.obra_id = p_obra_id)
  ORDER BY e.created_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.portal_contar_mensagens_nao_lidas(p_token text)
 RETURNS TABLE(projeto_id uuid, obra_id uuid, entrega_id uuid, total integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_session json;
  v_cliente uuid;
  v_empresa uuid;
BEGIN
  v_session := public.portal_sessao_leitura(p_token);
  IF v_session IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida ou expirada';
  END IF;
  v_cliente := (v_session ->> 'cliente_id')::uuid;
  v_empresa := (v_session ->> 'empresa_id')::uuid;

  RETURN QUERY
  SELECT pm.projeto_id, pm.obra_id, pm.entrega_id, count(*)::integer
  FROM portal_mensagens pm
  WHERE pm.empresa_id = v_empresa
    AND pm.autor_tipo = 'escritorio'
    AND pm.interna = false
    AND pm.lida_pelo_cliente_em IS NULL
    AND (
      EXISTS (SELECT 1 FROM projetos p WHERE p.id = pm.projeto_id AND p.cliente_id = v_cliente)
      OR EXISTS (
        SELECT 1 FROM obras o
        WHERE o.id = pm.obra_id AND o.cliente_id = v_cliente
          AND o.modelo_cobranca = 'administracao' AND o.visivel_portal = true AND o.deleted_at IS NULL
      )
    )
  GROUP BY pm.projeto_id, pm.obra_id, pm.entrega_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_cliente_projetos(p_token text DEFAULT NULL::text)
 RETURNS SETOF json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sessao json;
  v_cliente_id UUID;
  v_empresa_id UUID;
BEGIN
  v_sessao := public.portal_sessao_leitura(p_token);
  v_cliente_id := (v_sessao ->> 'cliente_id')::uuid;
  v_empresa_id := (v_sessao ->> 'empresa_id')::uuid;

  IF v_cliente_id IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida';
  END IF;

  RETURN QUERY
  SELECT json_build_object(
    'projeto_id',    p.id,
    'projeto_nome',  p.nome,
    'projeto_codigo', p.codigo_projeto,
    'projeto_status', p.status,
    'data_inicio',   p.data_inicio,
    'data_previsao', p.data_previsao,
    'valor_contrato', p.valor_contrato,
    'empresa_nome',  e.nome,
    'disciplinas', COALESCE(
      (
        SELECT json_agg(json_build_object(
          'disciplina', pd.nome,
          'status',     pd.status
        ))
        FROM projeto_disciplinas pd
        WHERE pd.projeto_id = p.id
      ),
      '[]'::json
    )
  )
  FROM projetos p
  JOIN empresas e ON e.id = p.empresa_id
  WHERE p.cliente_id = v_cliente_id
    AND p.empresa_id = v_empresa_id
    AND p.deleted_at IS NULL
  ORDER BY
    CASE p.status
      WHEN 'Em andamento' THEN 1
      WHEN 'Revisão'      THEN 2
      WHEN 'Planejamento' THEN 3
      WHEN 'Paralisado'   THEN 4
      WHEN 'Concluído'    THEN 5
      WHEN 'Cancelado'    THEN 6
    END,
    p.created_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_cliente_projeto_detail(p_projeto_id uuid, p_token text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sessao json;
  v_cliente_id uuid;
  v_empresa_id uuid;
  result       json;
BEGIN
  v_sessao := public.portal_sessao_leitura(p_token);
  v_cliente_id := (v_sessao ->> 'cliente_id')::uuid;
  v_empresa_id := (v_sessao ->> 'empresa_id')::uuid;

  IF v_cliente_id IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida';
  END IF;

  SELECT json_build_object(
    'projeto_id',              p.id,
    'cliente_id',              p.cliente_id,
    'empresa_id',              p.empresa_id,
    'projeto_nome',            p.nome,
    'projeto_status',          p.status,
    'projeto_codigo',          p.codigo_projeto,
    'data_inicio',             p.data_inicio,
    'data_previsao',           p.data_previsao,
    'data_final',              p.data_final,
    'valor_contrato',          p.valor_contrato,
    'cliente_nome',            c.nome,
    'empresa_nome',            e.nome,
    'proposta_aguardando_aprovacao', EXISTS (
      SELECT 1 FROM propostas pr
      WHERE pr.projeto_id = p.id
        AND pr.empresa_id = p.empresa_id
        AND pr.status = 'enviada'
        AND pr.deleted_at IS NULL
    ),
    'disciplinas',             COALESCE(
      (SELECT json_agg(
         json_build_object(
           'disciplina',       pd.nome,
           'status',           pd.status,
           'data_inicio',      pd.data_inicio,
           'data_previsao',    pd.data_fim,
           'data_final',       pd.data_fim_real,
           'responsavel_nome', (
             SELECT string_agg(ps.nome, ', ')
             FROM projeto_disciplina_responsaveis pdr
             JOIN pessoas ps ON ps.id = pdr.pessoa_id
             WHERE pdr.projeto_disciplina_id = pd.id
           )
         ) ORDER BY pd.created_at
       )
       FROM projeto_disciplinas pd
       WHERE pd.projeto_id = p.id),
      '[]'::json
    ),
    'receitas',                COALESCE(
      (SELECT json_agg(
         json_build_object(
           'id',                  r.id,
           'descricao',           r.descricao,
           'valor',               r.valor,
           'data_vencimento',     r.data_vencimento,
           'data_recebimento',    r.data_recebimento,
           'status',              r.status
         ) ORDER BY r.data_vencimento ASC NULLS LAST
       )
       FROM receitas r
       WHERE r.projeto_id = p.id
         AND r.deleted_at IS NULL),
      '[]'::json
    ),
    'portal_entregas_pendentes', (
      SELECT COUNT(*)::int
      FROM portal_entregas pent
      WHERE pent.projeto_id = p.id
        AND pent.status = 'pendente'
    )
  ) INTO result
  FROM projetos p
  JOIN clientes c ON c.id = p.cliente_id
  JOIN empresas e ON e.id = p.empresa_id
  WHERE p.id = p_projeto_id
    AND p.cliente_id = v_cliente_id
    AND p.empresa_id = v_empresa_id
    AND p.deleted_at IS NULL;

  IF result IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado';
  END IF;

  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.portal_verify_session(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_account RECORD;
  v_token_hash TEXT;
  v_new_token_plain TEXT;
  v_new_token_hash TEXT;
BEGIN
  IF p_token IS NULL OR p_token = '' THEN
    RETURN NULL;
  END IF;

  v_token_hash := encode(digest(p_token, 'sha256'), 'hex');

  SELECT id, cliente_id, empresa_id, nome, email, must_change_password
  INTO v_account
  FROM cliente_portal_accounts
  WHERE token_sessao = v_token_hash
    AND token_expira_em > NOW()
    AND ativo = true;

  IF v_account IS NULL THEN
    -- Prévia do escritório: não rotaciona nem mexe na conta do cliente.
    RETURN public.portal_sessao_leitura(p_token);
  END IF;

  -- Rotacao: gera novo token a cada verify bem-sucedido
  v_new_token_plain := encode(gen_random_bytes(32), 'hex');
  v_new_token_hash := encode(digest(v_new_token_plain, 'sha256'), 'hex');

  UPDATE cliente_portal_accounts
  SET token_sessao = v_new_token_hash,
      token_expira_em = NOW() + INTERVAL '7 days',
      ultimo_acesso = NOW()
  WHERE id = v_account.id;

  RETURN json_build_object(
    'id', v_account.id,
    'cliente_id', v_account.cliente_id,
    'empresa_id', v_account.empresa_id,
    'nome', v_account.nome,
    'email', v_account.email,
    'must_change_password', COALESCE(v_account.must_change_password, false),
    'new_token', v_new_token_plain
  );
END;
$function$;
