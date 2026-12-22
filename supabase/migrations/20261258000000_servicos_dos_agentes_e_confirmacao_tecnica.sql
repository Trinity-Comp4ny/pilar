-- SPEC 177: serviços dos agentes (ligar, pausar, histórico) e confirmação técnica.
--
-- 1. agente_servicos: o que cada empresa deixou ligado. Pausar impede execução nova; o que já
--    foi preparado continua visível.
-- 2. disciplina_confirmacoes: pedido de confirmação e resposta de uma PESSOA sobre a situação da
--    disciplina. Arquivo novo é evidência, nunca muda status. Toda troca de status feita por
--    pessoa também entra aqui, então o histórico diz de onde veio cada situação.
-- 3. confirmacao_tecnica_gerar(): regra (sem IA) que decide a quem perguntar. No máximo um pedido
--    por pessoa por dia e um pedido aberto por disciplina. Nasce desligado: avisa a equipe.
-- 4. Leituras da central: agentes_servicos(), agentes_historico(), disciplinas_evidencias().

-- ---------------------------------------------------------------------------
-- 1. Serviços ligados e pausados
-- ---------------------------------------------------------------------------
CREATE TABLE public.agente_servicos (
  empresa_id     uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  servico        text NOT NULL CHECK (servico IN
                   ('acompanhamento', 'cobranca', 'guardiao_margem', 'monitorar_arquivos', 'confirmacao_tecnica')),
  ativo          boolean NOT NULL,
  alterado_por   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  alterado_em    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, servico)
);
CREATE INDEX idx_agente_servicos_alterado_por ON public.agente_servicos (alterado_por);

COMMENT ON TABLE public.agente_servicos IS
  'SPEC 177. Escolha da empresa por serviço. Sem linha vale o padrão de agente_servico_ativo(). Escrita só por agente_servico_definir().';

ALTER TABLE public.agente_servicos ENABLE ROW LEVEL SECURITY;
CREATE POLICY agente_servicos_select ON public.agente_servicos
  FOR SELECT TO authenticated USING (empresa_id = (SELECT public.get_user_empresa_id()));
REVOKE ALL ON public.agente_servicos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.agente_servicos TO authenticated;
GRANT ALL ON public.agente_servicos TO service_role;

CREATE FUNCTION public.agente_servico_ativo(p_empresa uuid, p_servico text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT s.ativo FROM public.agente_servicos s WHERE s.empresa_id = p_empresa AND s.servico = p_servico),
    p_servico <> 'confirmacao_tecnica');
$$;
REVOKE ALL ON FUNCTION public.agente_servico_ativo(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agente_servico_ativo(uuid, text) TO service_role;

CREATE FUNCTION public.agente_servico_definir(p_servico text, p_ativo boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
BEGIN
  IF v_empresa IS NULL OR seguranca.eh_app_externo()
     OR public.get_user_role() NOT IN ('owner', 'admin', 'ultra_admin') THEN
    RAISE EXCEPTION 'só um administrador liga ou pausa serviços' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.agente_servicos (empresa_id, servico, ativo, alterado_por, alterado_em)
  VALUES (v_empresa, p_servico, p_ativo, auth.uid(), now())
  ON CONFLICT (empresa_id, servico) DO UPDATE
    SET ativo = EXCLUDED.ativo, alterado_por = EXCLUDED.alterado_por, alterado_em = now();
END;
$$;
REVOKE ALL ON FUNCTION public.agente_servico_definir(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agente_servico_definir(text, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. A pausa vale nas rotinas que já existem. Troca pontual, com conferência do trecho.
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.sub_177(p_def text, p_de text, p_para text, p_esperado integer)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_achou integer := (length(p_def) - length(replace(p_def, p_de, ''))) / length(p_de);
BEGIN
  IF v_achou <> p_esperado THEN
    RAISE EXCEPTION 'SPEC 177: esperava % ocorrência(s) de [%], achei %', p_esperado, p_de, v_achou;
  END IF;
  RETURN replace(p_def, p_de, p_para);
END;
$$;

DO $pausa$
DECLARE
  v_def text;
BEGIN
  -- Acompanhamento: não procura nem fecha pendência de empresa pausada.
  v_def := pg_get_functiondef('public.agente_pendencias_varrer(uuid)'::regprocedure);
  v_def := pg_temp.sub_177(v_def,
    $x$SELECT k.* FROM public.agente_pendencias_detectar_cobranca(p_empresa) k
  ) d$x$,
    $x$SELECT k.* FROM public.agente_pendencias_detectar_cobranca(p_empresa) k
  ) d
  WHERE public.agente_servico_ativo(d.empresa_id, 'acompanhamento')$x$, 1);
  v_def := pg_temp.sub_177(v_def,
    $x$AND ultima_deteccao < v_inicio$x$,
    $x$AND ultima_deteccao < v_inicio
     AND public.agente_servico_ativo(empresa_id, 'acompanhamento')$x$, 1);
  EXECUTE v_def;

  -- Cobrança: não prepara rascunho novo.
  v_def := pg_get_functiondef('public.cobranca_gerar_rascunhos(uuid)'::regprocedure);
  v_def := pg_temp.sub_177(v_def,
    $x$AND (p_empresa IS NULL OR r.empresa_id = p_empresa)
      AND c.email$x$,
    $x$AND (p_empresa IS NULL OR r.empresa_id = p_empresa)
      AND public.agente_servico_ativo(r.empresa_id, 'cobranca')
      AND c.email$x$, 1);
  EXECUTE v_def;

  -- Guardião de margem: a função agendada lê esta lista.
  v_def := pg_get_functiondef('public.projetos_com_escopo_estourado()'::regprocedure);
  v_def := pg_temp.sub_177(v_def,
    $x$WHERE p.deleted_at IS NULL AND p.status = 'Em andamento'$x$,
    $x$WHERE p.deleted_at IS NULL AND p.status = 'Em andamento'
    AND public.agente_servico_ativo(p.empresa_id, 'guardiao_margem')$x$, 1);
  EXECUTE v_def;

  -- Monitor de arquivos: pasta de empresa pausada não entra na fila.
  v_def := pg_get_functiondef('public.projeto_monitoramento_reivindicar()'::regprocedure);
  v_def := pg_temp.sub_177(v_def,
    $x$AND seguranca.projeto_monitoramento_elegivel(m.id)$x$,
    $x$AND public.agente_servico_ativo(m.empresa_id, 'monitorar_arquivos')
      AND seguranca.projeto_monitoramento_elegivel(m.id)$x$, 1);
  EXECUTE v_def;
END;
$pausa$;

-- ---------------------------------------------------------------------------
-- 3. Confirmação técnica
-- ---------------------------------------------------------------------------
CREATE TABLE public.disciplina_confirmacoes (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  projeto_id          uuid NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  disciplina_id       uuid NOT NULL REFERENCES public.projeto_disciplinas(id) ON DELETE CASCADE,
  origem              text NOT NULL CHECK (origem IN ('pilar', 'pessoa', 'edicao')),
  motivo              text CHECK (motivo IN ('arquivo_novo', 'prazo', 'sem_noticia', 'pedido')),
  evidencia           jsonb NOT NULL DEFAULT '{}'::jsonb,
  pedido_a            uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  pedido_por          uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  pedido_em           timestamptz NOT NULL DEFAULT now(),
  resposta            text CHECK (resposta IN
                        ('a_fazer', 'em_andamento', 'em_revisao', 'concluida', 'bloqueada', 'nao_sei')),
  observacao          text CHECK (length(observacao) <= 1000),
  status_anterior     text,
  previsao_anterior   date,
  previsao            date,
  previsao_aplicada_em timestamptz,
  respondido_em       timestamptz,
  respondido_por      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  encerrado_em        timestamptz,
  CHECK ((resposta IS NULL) = (respondido_em IS NULL))
);

COMMENT ON TABLE public.disciplina_confirmacoes IS
  'SPEC 177. Pedido de confirmação e resposta de uma pessoa sobre a disciplina. origem: pilar (rotina), pessoa (pedido ou registro manual), edicao (status trocado na tela). encerrado_em: pedido que perdeu o sentido sem resposta.';
COMMENT ON COLUMN public.disciplina_confirmacoes.evidencia IS
  'Fatos da regra que motivaram o pedido (fonte, pasta, contagem de arquivos, data). Nada aqui vem de modelo.';

CREATE UNIQUE INDEX disciplina_confirmacoes_aberta_uniq
  ON public.disciplina_confirmacoes (disciplina_id) WHERE respondido_em IS NULL AND encerrado_em IS NULL;
CREATE INDEX idx_disciplina_confirmacoes_disciplina ON public.disciplina_confirmacoes (disciplina_id, respondido_em DESC);
CREATE INDEX idx_disciplina_confirmacoes_empresa ON public.disciplina_confirmacoes (empresa_id, pedido_em DESC);
CREATE INDEX idx_disciplina_confirmacoes_pedido_a ON public.disciplina_confirmacoes (pedido_a, pedido_em DESC);
CREATE INDEX idx_disciplina_confirmacoes_projeto ON public.disciplina_confirmacoes (projeto_id);
CREATE INDEX idx_disciplina_confirmacoes_pedido_por ON public.disciplina_confirmacoes (pedido_por);
CREATE INDEX idx_disciplina_confirmacoes_respondido_por ON public.disciplina_confirmacoes (respondido_por);

ALTER TABLE public.disciplina_confirmacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY disciplina_confirmacoes_select ON public.disciplina_confirmacoes
  FOR SELECT TO authenticated USING (
    empresa_id = (SELECT public.get_user_empresa_id())
    AND (SELECT public.user_has_feature('projetos', 'viewer'))
  );
REVOKE ALL ON public.disciplina_confirmacoes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.disciplina_confirmacoes TO authenticated;
GRANT ALL ON public.disciplina_confirmacoes TO service_role;

-- Status trocado na tela por uma pessoa: fica no histórico e encerra o pedido aberto.
CREATE FUNCTION public.tg_disciplina_status_registrar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_pessoa   uuid;
  v_empresa  uuid;
  v_resposta text;
  v_aberta   uuid;
BEGIN
  IF auth.uid() IS NULL OR current_setting('pilar.confirmando', true) = '1' THEN
    RETURN NULL;
  END IF;
  SELECT p.empresa_id INTO v_empresa FROM public.projetos p WHERE p.id = NEW.projeto_id;
  SELECT pr.id INTO v_pessoa FROM public.profiles pr WHERE pr.id = auth.uid();
  IF v_pessoa IS NULL OR v_empresa IS NULL THEN
    RETURN NULL;
  END IF;

  v_resposta := CASE
    WHEN public.pilar_disciplina_pausada(NEW.status) THEN 'bloqueada'
    WHEN public.pilar_status_bucket(NEW.status) = 'concluida' THEN 'concluida'
    WHEN public.pilar_status_bucket(NEW.status) = 'fazendo' THEN 'em_andamento'
    ELSE 'a_fazer' END;

  UPDATE public.disciplina_confirmacoes
     SET resposta = v_resposta, status_anterior = OLD.status, respondido_em = now(), respondido_por = v_pessoa
   WHERE disciplina_id = NEW.id AND respondido_em IS NULL AND encerrado_em IS NULL
  RETURNING id INTO v_aberta;

  IF v_aberta IS NULL THEN
    INSERT INTO public.disciplina_confirmacoes
      (empresa_id, projeto_id, disciplina_id, origem, resposta, status_anterior, respondido_em, respondido_por)
    VALUES (v_empresa, NEW.projeto_id, NEW.id, 'edicao', v_resposta, OLD.status, now(), v_pessoa);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_disciplina_status_registrar() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_disciplina_status_registrar
  AFTER UPDATE OF status ON public.projeto_disciplinas
  FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION public.tg_disciplina_status_registrar();

-- Última leitura de arquivo por disciplina, só da pasta ligada à própria disciplina.
CREATE FUNCTION seguranca.disciplina_arquivos(p_empresa uuid)
RETURNS TABLE (disciplina_id uuid, fonte text, pasta text, ultima_ok timestamptz, ultimo_estado text,
               evento_em timestamptz, novos integer, alterados integer)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
  WITH vinculos AS (
    SELECT m.id, d.projeto_disciplina_id AS disciplina_id, 'drive'::text AS fonte, d.nome AS pasta,
           m.ultima_ok, m.ultimo_estado
    FROM seguranca.projeto_monitoramentos m
    JOIN public.drive_pastas d ON d.id = m.drive_pasta_id
    WHERE m.revogado_em IS NULL AND d.projeto_disciplina_id IS NOT NULL
      AND (p_empresa IS NULL OR m.empresa_id = p_empresa)
    UNION ALL
    SELECT m.id, v.disciplina_id, 'autodesk', r.nome, m.ultima_ok, m.ultimo_estado
    FROM seguranca.projeto_monitoramentos m
    JOIN public.autodesk_recursos r ON r.id = m.autodesk_recurso_id
    JOIN public.autodesk_vinculos v ON v.recurso_id = r.id
    WHERE m.revogado_em IS NULL AND (p_empresa IS NULL OR m.empresa_id = p_empresa)
  )
  SELECT DISTINCT ON (v.disciplina_id) v.disciplina_id, v.fonte, v.pasta, v.ultima_ok, v.ultimo_estado,
         e.observado_em, e.novos, e.alterados
  FROM vinculos v
  LEFT JOIN LATERAL (
    SELECT x.observado_em, x.novos, x.alterados FROM seguranca.projeto_monitoramento_eventos x
    WHERE x.monitoramento_id = v.id ORDER BY x.observado_em DESC LIMIT 1
  ) e ON true
  ORDER BY v.disciplina_id, e.observado_em DESC NULLS LAST, v.ultima_ok DESC NULLS LAST;
$$;
REVOKE ALL ON FUNCTION seguranca.disciplina_arquivos(uuid) FROM PUBLIC, anon, authenticated;

-- Regra de quem perguntar. Dias úteis; uma pergunta por pessoa por dia; nunca repete pedido aberto.
CREATE FUNCTION public.confirmacao_tecnica_gerar(p_empresa uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_hoje    date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_criados integer := 0;
  rec       record;
  v_id      uuid;
BEGIN
  -- Pedido de disciplina que já fechou, pausou ou saiu do ar perde o sentido.
  UPDATE public.disciplina_confirmacoes c
     SET encerrado_em = now()
    FROM public.projeto_disciplinas d
    JOIN public.projetos p ON p.id = d.projeto_id
   WHERE d.id = c.disciplina_id AND c.respondido_em IS NULL AND c.encerrado_em IS NULL
     AND (p_empresa IS NULL OR c.empresa_id = p_empresa)
     AND (public.pilar_status_bucket(d.status) = 'concluida' OR public.pilar_disciplina_pausada(d.status)
          OR p.deleted_at IS NOT NULL);

  FOR rec IN
    WITH candidatas AS (
      SELECT p.empresa_id, d.projeto_id, d.id AS disciplina_id, d.nome, p.nome AS projeto_nome, d.status, d.data_fim,
             resp.profile_id, ult.em AS ultima, a.fonte, a.pasta, a.evento_em, a.novos, a.alterados,
             CASE
               WHEN a.evento_em > ult.em AND a.evento_em > now() - interval '7 days' THEN 'arquivo_novo'
               WHEN d.data_fim <= v_hoje + 3 AND ult.em < now() - interval '3 days' THEN 'prazo'
               WHEN ult.em < now() - interval '10 days' THEN 'sem_noticia'
             END AS motivo
      FROM public.projeto_disciplinas d
      JOIN public.projetos p ON p.id = d.projeto_id
      JOIN LATERAL (
        SELECT pr.id AS profile_id
        FROM public.projeto_disciplina_responsaveis r
        JOIN public.pessoas pe ON pe.id = r.pessoa_id AND pe.deleted_at IS NULL
        JOIN public.profiles pr ON pr.id = pe.profile_id AND pr.empresa_id = p.empresa_id AND pr.desativado_em IS NULL
        WHERE r.projeto_disciplina_id = d.id ORDER BY r.id LIMIT 1
      ) resp ON true
      CROSS JOIN LATERAL (
        SELECT COALESCE(
          (SELECT max(c.respondido_em) FROM public.disciplina_confirmacoes c WHERE c.disciplina_id = d.id),
          d.updated_at, d.created_at, '-infinity'::timestamptz) AS em
      ) ult
      LEFT JOIN seguranca.disciplina_arquivos(p_empresa) a ON a.disciplina_id = d.id
      WHERE p.deleted_at IS NULL
        AND p.status::text IN ('Planejamento', 'Execução', 'Em andamento', 'Revisão')
        AND (p_empresa IS NULL OR p.empresa_id = p_empresa)
        AND public.agente_servico_ativo(p.empresa_id, 'confirmacao_tecnica')
        AND NOT public.empresa_assinatura_suspensa(p.empresa_id)
        AND NOT public.pilar_disciplina_pausada(d.status)
        AND (public.pilar_status_bucket(d.status) = 'fazendo'
             OR (public.pilar_status_bucket(d.status) = 'a_fazer' AND d.data_inicio <= v_hoje))
        AND NOT EXISTS (
          SELECT 1 FROM public.disciplina_confirmacoes c
          WHERE c.disciplina_id = d.id AND c.respondido_em IS NULL AND c.encerrado_em IS NULL)
    )
    SELECT DISTINCT ON (c.profile_id) c.*
    FROM candidatas c
    WHERE c.motivo IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.disciplina_confirmacoes x
        WHERE x.pedido_a = c.profile_id AND x.origem = 'pilar'
          AND (x.pedido_em AT TIME ZONE 'America/Sao_Paulo')::date = v_hoje)
    ORDER BY c.profile_id,
             CASE c.motivo WHEN 'arquivo_novo' THEN 0 WHEN 'prazo' THEN 1 ELSE 2 END,
             c.data_fim NULLS LAST, c.disciplina_id
  LOOP
    INSERT INTO public.disciplina_confirmacoes
      (empresa_id, projeto_id, disciplina_id, origem, motivo, pedido_a, status_anterior, previsao_anterior, evidencia)
    VALUES (rec.empresa_id, rec.projeto_id, rec.disciplina_id, 'pilar', rec.motivo, rec.profile_id, rec.status, rec.data_fim,
      CASE WHEN rec.motivo = 'arquivo_novo'
        THEN jsonb_build_object('fonte', rec.fonte, 'pasta', rec.pasta, 'em', rec.evento_em,
                                'novos', rec.novos, 'alterados', rec.alterados)
        ELSE jsonb_build_object('ultima_confirmacao', NULLIF(rec.ultima, '-infinity'::timestamptz), 'prazo', rec.data_fim) END)
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      v_criados := v_criados + 1;
      PERFORM public.notificar(rec.empresa_id, ARRAY[rec.profile_id], 'confirmacao_tecnica', 'disciplina', 'medium',
        'Como está ' || rec.nome || '?', rec.projeto_nome || '. Responda com um toque em Tarefas.',
        'disciplina_confirmacao', v_id, '/gestao/tarefas');
    END IF;
  END LOOP;
  RETURN v_criados;
END;
$$;
REVOKE ALL ON FUNCTION public.confirmacao_tecnica_gerar(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirmacao_tecnica_gerar(uuid) TO service_role;

-- Pedir agora a quem responde pela disciplina.
CREATE FUNCTION public.disciplina_confirmacao_pedir(p_disciplina uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_d       record;
  v_dest    uuid;
  v_id      uuid;
BEGIN
  SELECT d.id, d.nome, d.status, d.data_fim, d.projeto_id, p.nome AS projeto_nome INTO v_d
  FROM public.projeto_disciplinas d JOIN public.projetos p ON p.id = d.projeto_id
  WHERE d.id = p_disciplina AND p.empresa_id = v_empresa AND p.deleted_at IS NULL;
  IF NOT FOUND OR seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'disciplina não encontrada ou sem permissão' USING ERRCODE = '42501';
  END IF;
  IF public.pilar_status_bucket(v_d.status) = 'concluida' THEN
    RAISE EXCEPTION 'A disciplina já está concluída.' USING ERRCODE = '22023';
  END IF;

  SELECT c.id INTO v_id FROM public.disciplina_confirmacoes c
  WHERE c.disciplina_id = p_disciplina AND c.respondido_em IS NULL AND c.encerrado_em IS NULL;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  SELECT pr.id INTO v_dest
  FROM public.projeto_disciplina_responsaveis r
  JOIN public.pessoas pe ON pe.id = r.pessoa_id AND pe.deleted_at IS NULL
  JOIN public.profiles pr ON pr.id = pe.profile_id AND pr.empresa_id = v_empresa AND pr.desativado_em IS NULL
  WHERE r.projeto_disciplina_id = p_disciplina ORDER BY r.id LIMIT 1;
  IF v_dest IS NULL THEN
    RAISE EXCEPTION 'A disciplina não tem responsável com acesso à Pilar.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.disciplina_confirmacoes
    (empresa_id, projeto_id, disciplina_id, origem, motivo, pedido_a, pedido_por, status_anterior, previsao_anterior)
  VALUES (v_empresa, v_d.projeto_id, p_disciplina, 'pessoa', 'pedido', v_dest, auth.uid(), v_d.status, v_d.data_fim)
  RETURNING id INTO v_id;
  PERFORM public.notificar(v_empresa, ARRAY[v_dest], 'confirmacao_tecnica', 'disciplina', 'medium',
    'Como está ' || v_d.nome || '?', v_d.projeto_nome || '. Responda com um toque em Tarefas.',
    'disciplina_confirmacao', v_id, '/gestao/tarefas');
  RETURN v_id;
END;
$$;

-- Resposta de uma pessoa: responde o pedido aberto ou registra sem pedido. Única porta que leva a
-- confirmação para o status. Nova previsão fica informada; só muda o cronograma quando alguém aplica.
CREATE FUNCTION public.disciplina_confirmar(
  p_disciplina uuid,
  p_resposta   text,
  p_previsao   date DEFAULT NULL,
  p_observacao text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_obs     text := NULLIF(btrim(p_observacao), '');
  v_d       record;
  v_id      uuid;
BEGIN
  SELECT d.id, d.nome, d.status, d.data_fim, d.projeto_id, p.nome AS projeto_nome INTO v_d
  FROM public.projeto_disciplinas d JOIN public.projetos p ON p.id = d.projeto_id
  WHERE d.id = p_disciplina AND p.empresa_id = v_empresa AND p.deleted_at IS NULL
  FOR UPDATE OF d;
  IF NOT FOUND OR seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'disciplina não encontrada ou sem permissão' USING ERRCODE = '42501';
  END IF;
  IF p_resposta IS NULL OR p_resposta NOT IN ('em_andamento', 'em_revisao', 'concluida', 'bloqueada', 'nao_sei') THEN
    RAISE EXCEPTION 'resposta inválida' USING ERRCODE = '22023';
  END IF;
  IF p_resposta = 'bloqueada' AND v_obs IS NULL THEN
    RAISE EXCEPTION 'Diga o que está bloqueando a disciplina.' USING ERRCODE = '22023';
  END IF;
  IF p_resposta = 'concluida' AND EXISTS (
    SELECT 1 FROM public.projeto_disciplina_checklist k WHERE k.projeto_disciplina_id = p_disciplina AND NOT k.concluido
  ) THEN
    RAISE EXCEPTION 'O checklist da disciplina ainda tem itens em aberto.' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('pilar.confirmando', '1', true);
  IF p_resposta = 'bloqueada' THEN
    IF NOT public.pilar_disciplina_pausada(v_d.status) THEN
      PERFORM public.rpc_pausar_disciplina(p_disciplina, v_obs);
    END IF;
  ELSIF p_resposta <> 'nao_sei' THEN
    IF public.pilar_disciplina_pausada(v_d.status) THEN
      PERFORM public.rpc_retomar_disciplina(p_disciplina);
    END IF;
    UPDATE public.projeto_disciplinas
       SET status = public.pilar_disciplina_status_canonico(
             CASE WHEN p_resposta = 'concluida' THEN 'concluida' ELSE 'fazendo' END)
     WHERE id = p_disciplina
       AND public.pilar_status_bucket(status) <> CASE WHEN p_resposta = 'concluida' THEN 'concluida' ELSE 'fazendo' END;
  END IF;
  PERFORM set_config('pilar.confirmando', '', true);

  UPDATE public.disciplina_confirmacoes
     SET resposta = p_resposta, observacao = v_obs, status_anterior = v_d.status,
         previsao_anterior = v_d.data_fim, previsao = p_previsao,
         respondido_em = now(), respondido_por = auth.uid()
   WHERE disciplina_id = p_disciplina AND respondido_em IS NULL AND encerrado_em IS NULL
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    INSERT INTO public.disciplina_confirmacoes
      (empresa_id, projeto_id, disciplina_id, origem, resposta, observacao, status_anterior, previsao_anterior,
       previsao, respondido_em, respondido_por)
    VALUES (v_empresa, v_d.projeto_id, p_disciplina, 'pessoa', p_resposta, v_obs, v_d.status, v_d.data_fim,
       p_previsao, now(), auth.uid())
    RETURNING id INTO v_id;
  END IF;

  IF p_resposta = 'bloqueada' THEN
    PERFORM public.notificar(v_empresa, array_remove(public._notif_gestao(v_empresa), auth.uid()),
      'disciplina_bloqueada', 'disciplina', 'high', v_d.nome || ' bloqueada', v_d.projeto_nome || ': ' || v_obs,
      'disciplina', p_disciplina, '/projetos/' || v_d.projeto_id || '#disciplinas');
  END IF;
  RETURN v_id;
END;
$$;

-- Leva a previsão informada para o cronograma interno. O prazo do contrato não muda.
CREATE FUNCTION public.disciplina_previsao_aplicar(p_confirmacao uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_c record;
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
  UPDATE public.disciplina_confirmacoes SET previsao_aplicada_em = now() WHERE id = p_confirmacao;
END;
$$;

REVOKE ALL ON FUNCTION public.disciplina_confirmacao_pedir(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.disciplina_confirmar(uuid, text, date, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.disciplina_previsao_aplicar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.disciplina_confirmacao_pedir(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.disciplina_confirmar(uuid, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.disciplina_previsao_aplicar(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Leituras
-- ---------------------------------------------------------------------------
-- Evidência e última confirmação das disciplinas abertas. "Sem confirmação" = mais de 10 dias sem
-- resposta de pessoa. Ausência de arquivo novo é fato, nunca diagnóstico de atraso.
CREATE FUNCTION public.disciplinas_evidencias(p_projeto uuid DEFAULT NULL)
RETURNS TABLE (
  disciplina_id uuid, projeto_id uuid, fonte text, pasta text, leitura_em timestamptz, leitura_ok boolean,
  arquivo_em timestamptz, arquivos_novos integer, arquivos_alterados integer, arquivo_sem_resposta boolean,
  confirmado_em timestamptz, confirmado_por text, resposta text, observacao text,
  confirmacao_id uuid, previsao date, previsao_aplicada boolean,
  pedido_id uuid, pedido_em timestamptz, pedido_a text, sem_confirmacao boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT d.id, d.projeto_id, a.fonte, a.pasta, a.ultima_ok, a.ultimo_estado IS NULL OR a.ultimo_estado = 'ok',
         a.evento_em, a.novos, a.alterados,
         a.evento_em IS NOT NULL AND a.evento_em > COALESCE(u.respondido_em, '-infinity'::timestamptz),
         u.respondido_em, NULLIF(btrim(concat_ws(' ', pu.first_name, pu.last_name)), ''), u.resposta, u.observacao,
         u.id, u.previsao, u.previsao_aplicada_em IS NOT NULL,
         q.id, q.pedido_em, NULLIF(btrim(concat_ws(' ', pq.first_name, pq.last_name)), ''),
         COALESCE(u.respondido_em, d.updated_at, d.created_at) < now() - interval '10 days'
  FROM public.projeto_disciplinas d
  JOIN public.projetos p ON p.id = d.projeto_id AND p.deleted_at IS NULL
  LEFT JOIN seguranca.disciplina_arquivos(public.get_user_empresa_id()) a ON a.disciplina_id = d.id
  LEFT JOIN LATERAL (
    SELECT c.* FROM public.disciplina_confirmacoes c
    WHERE c.disciplina_id = d.id AND c.respondido_em IS NOT NULL ORDER BY c.respondido_em DESC LIMIT 1
  ) u ON true
  LEFT JOIN public.profiles pu ON pu.id = u.respondido_por
  LEFT JOIN public.disciplina_confirmacoes q
    ON q.disciplina_id = d.id AND q.respondido_em IS NULL AND q.encerrado_em IS NULL
  LEFT JOIN public.profiles pq ON pq.id = q.pedido_a
  WHERE p.empresa_id = public.get_user_empresa_id()
    AND NOT seguranca.eh_app_externo()
    AND public.user_has_feature('projetos', 'viewer')
    AND (p_projeto IS NULL OR d.projeto_id = p_projeto)
    AND public.pilar_status_bucket(d.status) <> 'concluida';
$$;

-- Situação de cada serviço para a central.
CREATE FUNCTION public.agentes_servicos()
RETURNS TABLE (
  servico text, ativo boolean, alterado_em timestamptz, alterado_por text,
  ultima_execucao timestamptz, com_falha boolean, preparados integer, fontes integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH e AS (SELECT public.get_user_empresa_id() AS id),
  base AS (
    SELECT s.nome, s.hb FROM (VALUES
      ('acompanhamento', 'acompanhamento_cron'), ('cobranca', 'acompanhamento_cron'),
      ('guardiao_margem', 'guardiao_margem_cron'), ('monitorar_arquivos', NULL),
      ('confirmacao_tecnica', 'confirmacao_tecnica_cron')) AS s(nome, hb)
  ),
  mon AS (
    SELECT max(m.ultima_execucao) AS ultima, count(*)::integer AS fontes,
           bool_or(m.ultimo_estado IS NOT NULL AND m.ultimo_estado <> 'ok') AS falha
    FROM seguranca.projeto_monitoramentos m, e WHERE m.empresa_id = e.id AND m.revogado_em IS NULL
  )
  SELECT b.nome, public.agente_servico_ativo(e.id, b.nome), s.alterado_em,
    NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
    CASE WHEN b.nome = 'monitorar_arquivos' THEN mon.ultima ELSE h.last_run_at END,
    CASE WHEN b.nome = 'monitorar_arquivos' THEN COALESCE(mon.falha, false)
         ELSE COALESCE(h.last_status = 'failed', false) END,
    CASE b.nome
      WHEN 'acompanhamento' THEN (SELECT count(*)::integer FROM public.agente_pendencias ap
        WHERE ap.empresa_id = e.id AND ap.status = 'aberta' AND public.agente_pendencia_visivel(ap.area))
      WHEN 'cobranca' THEN CASE WHEN public.agente_pendencia_visivel('financeiro') THEN
        (SELECT count(*)::integer FROM public.cobrancas c WHERE c.empresa_id = e.id AND c.status = 'rascunho') ELSE 0 END
      WHEN 'guardiao_margem' THEN CASE WHEN public.agente_pendencia_visivel('orcamento') THEN
        (SELECT count(*)::integer FROM public.escopos x WHERE x.empresa_id = e.id AND x.deleted_at IS NULL
           AND x.tipo = 'aditivo' AND x.status = 'rascunho' AND x.created_by IS NULL) ELSE 0 END
      WHEN 'confirmacao_tecnica' THEN (SELECT count(*)::integer FROM public.disciplina_confirmacoes c
        WHERE c.empresa_id = e.id AND c.respondido_em IS NULL AND c.encerrado_em IS NULL)
      ELSE 0 END,
    CASE WHEN b.nome = 'monitorar_arquivos' THEN mon.fontes END
  FROM base b CROSS JOIN e CROSS JOIN mon
  LEFT JOIN public.agente_servicos s ON s.empresa_id = e.id AND s.servico = b.nome
  LEFT JOIN public.profiles pr ON pr.id = s.alterado_por
  LEFT JOIN public.agent_cron_heartbeats h ON h.agent_type = b.hb
  WHERE e.id IS NOT NULL AND NOT seguranca.eh_app_externo();
$$;

-- O que os agentes fizeram, do mais novo para o mais antigo, com a evidência de cada linha.
-- Cada bloco repete a regra de quem vê a área de origem.
CREATE FUNCTION public.agentes_historico(
  p_antes timestamptz DEFAULT NULL, p_limite integer DEFAULT 50, p_servico text DEFAULT NULL, p_so_falhas boolean DEFAULT false
)
RETURNS TABLE (
  id text, quando timestamptz, servico text, evento text, titulo text, evidencia jsonb, autor text, falha boolean, link text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH e AS (
    SELECT public.get_user_empresa_id() AS id,
           public.agente_pendencia_visivel('financeiro') AS financeiro,
           public.agente_pendencia_visivel('orcamento') AS orcamento,
           public.agente_pendencia_visivel('prazos') AS projetos
  ),
  linhas AS (
    SELECT 'm' || v.id AS id, v.observado_em AS quando, 'monitorar_arquivos' AS servico, 'arquivos' AS evento,
      p.nome AS titulo,
      jsonb_build_object('fonte', CASE WHEN m.drive_pasta_id IS NULL THEN 'autodesk' ELSE 'drive' END,
        'pasta', COALESCE(d.nome, r.nome), 'novos', v.novos, 'alterados', v.alterados) AS evidencia,
      NULL::uuid AS autor_id, false AS falha, '/projetos/' || p.id || '#arquivos' AS link
    FROM e JOIN seguranca.projeto_monitoramento_eventos v ON v.empresa_id = e.id AND e.projetos
    JOIN seguranca.projeto_monitoramentos m ON m.id = v.monitoramento_id
    JOIN public.projetos p ON p.id = m.projeto_id AND p.deleted_at IS NULL
    LEFT JOIN public.drive_pastas d ON d.id = m.drive_pasta_id
    LEFT JOIN public.autodesk_recursos r ON r.id = m.autodesk_recurso_id
    UNION ALL
    SELECT 'f' || m.id, m.ultima_execucao, 'monitorar_arquivos', 'falha_leitura', p.nome,
      jsonb_build_object('fonte', CASE WHEN m.drive_pasta_id IS NULL THEN 'autodesk' ELSE 'drive' END,
        'pasta', COALESCE(d.nome, r.nome), 'ultima_ok', m.ultima_ok),
      NULL, true, '/projetos/' || p.id || '#arquivos'
    FROM e JOIN seguranca.projeto_monitoramentos m ON m.empresa_id = e.id AND e.projetos
    JOIN public.projetos p ON p.id = m.projeto_id AND p.deleted_at IS NULL
    LEFT JOIN public.drive_pastas d ON d.id = m.drive_pasta_id
    LEFT JOIN public.autodesk_recursos r ON r.id = m.autodesk_recurso_id
    WHERE m.revogado_em IS NULL AND m.ultimo_estado IS NOT NULL AND m.ultimo_estado <> 'ok'
    UNION ALL
    SELECT 'p' || c.id, c.pedido_em, 'confirmacao_tecnica', 'pedido', dd.nome || ', ' || p.nome,
      c.evidencia || jsonb_build_object('motivo', c.motivo,
        'pedido_a', NULLIF(btrim(concat_ws(' ', pa.first_name, pa.last_name)), '')),
      c.pedido_por, false, '/projetos/' || p.id || '#disciplinas'
    FROM e JOIN public.disciplina_confirmacoes c ON c.empresa_id = e.id AND e.projetos AND c.motivo IS NOT NULL
    JOIN public.projeto_disciplinas dd ON dd.id = c.disciplina_id
    JOIN public.projetos p ON p.id = c.projeto_id AND p.deleted_at IS NULL
    LEFT JOIN public.profiles pa ON pa.id = c.pedido_a
    UNION ALL
    SELECT 'r' || c.id, c.respondido_em, 'confirmacao_tecnica', 'resposta', dd.nome || ', ' || p.nome,
      jsonb_build_object('resposta', c.resposta, 'previsao', c.previsao, 'observacao', c.observacao),
      c.respondido_por, false, '/projetos/' || p.id || '#disciplinas'
    FROM e JOIN public.disciplina_confirmacoes c ON c.empresa_id = e.id AND e.projetos
      AND c.respondido_em IS NOT NULL AND c.origem <> 'edicao'
    JOIN public.projeto_disciplinas dd ON dd.id = c.disciplina_id
    JOIN public.projetos p ON p.id = c.projeto_id AND p.deleted_at IS NULL
    UNION ALL
    SELECT 'c' || c.id, c.criada_em, 'cobranca', 'preparada', c.assunto,
      jsonb_build_object('etapa', c.etapa, 'valor', c.fatos -> 'valor', 'vencimento', c.fatos -> 'vencimento'),
      NULL, false, '/agentes?aba=pendencias'
    FROM e JOIN public.cobrancas c ON c.empresa_id = e.id AND e.financeiro
    UNION ALL
    SELECT 'd' || c.id, c.decidida_em, 'cobranca', c.status, c.assunto,
      jsonb_build_object('etapa', c.etapa, 'valor', c.fatos -> 'valor', 'vencimento', c.fatos -> 'vencimento'),
      c.decidida_por, false, '/gestao/financeiro'
    FROM e JOIN public.cobrancas c ON c.empresa_id = e.id AND e.financeiro AND c.decidida_em IS NOT NULL
    UNION ALL
    SELECT 'e' || x.id, x.created_at, 'guardiao_margem', 'preparado', x.descricao,
      jsonb_build_object('projeto', p.nome, 'valor', x.valor_aditivo), NULL, false, '/projetos/' || p.id || '#escopo'
    FROM e JOIN public.escopos x ON x.empresa_id = e.id AND e.orcamento
      AND x.tipo = 'aditivo' AND x.created_by IS NULL AND x.deleted_at IS NULL
    JOIN public.projetos p ON p.id = x.projeto_id AND p.deleted_at IS NULL
    UNION ALL
    SELECT 'a' || ap.id, ap.primeira_deteccao, 'acompanhamento', 'achada', ap.titulo,
      jsonb_build_object('detalhe', ap.detalhe), NULL, false, ap.link
    FROM e JOIN public.agente_pendencias ap ON ap.empresa_id = e.id AND public.agente_pendencia_visivel(ap.area)
      AND ap.tipo <> 'cobranca_pronta'
    UNION ALL
    SELECT 'z' || ap.id, ap.resolvida_em, 'acompanhamento', 'resolvida', ap.titulo,
      jsonb_build_object('detalhe', ap.detalhe), NULL, false, ap.link
    FROM e JOIN public.agente_pendencias ap ON ap.empresa_id = e.id AND public.agente_pendencia_visivel(ap.area)
      AND ap.resolvida_em IS NOT NULL AND ap.tipo <> 'cobranca_pronta'
  )
  , pagina AS (
    -- WITH TIES: uma rodada acha várias coisas no mesmo instante, e a página seguinte pede "antes deste
    -- instante". Cortar no meio do empate perderia as que sobraram.
    SELECT * FROM linhas l
    WHERE NOT seguranca.eh_app_externo() AND l.quando IS NOT NULL AND (p_antes IS NULL OR l.quando < p_antes)
      AND (p_servico IS NULL OR l.servico = p_servico) AND (NOT p_so_falhas OR l.falha)
    ORDER BY l.quando DESC
    FETCH FIRST (LEAST(GREATEST(COALESCE(p_limite, 50), 1), 200)) ROWS WITH TIES
  )
  SELECT l.id, l.quando, l.servico, l.evento, l.titulo, l.evidencia,
         NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''), l.falha, l.link
  FROM pagina l LEFT JOIN public.profiles pr ON pr.id = l.autor_id
  ORDER BY l.quando DESC, l.titulo, l.id;
$$;

REVOKE ALL ON FUNCTION public.disciplinas_evidencias(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.agentes_servicos() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.agentes_historico(timestamptz, integer, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.disciplinas_evidencias(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.agentes_servicos() TO authenticated;
GRANT EXECUTE ON FUNCTION public.agentes_historico(timestamptz, integer, text, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Cron: dias úteis, 08h de Brasília
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.confirmacao_tecnica_cron()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_criados integer;
BEGIN
  v_criados := public.confirmacao_tecnica_gerar(NULL);
  PERFORM public.registrar_heartbeat_agente('confirmacao_tecnica_cron', 'ok', jsonb_build_object('criados', v_criados));
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'confirmacao_tecnica_cron falhou: %', SQLERRM;
  PERFORM public.registrar_heartbeat_agente('confirmacao_tecnica_cron', 'failed', jsonb_build_object('error', SQLERRM));
END;
$$;
REVOKE ALL ON FUNCTION public.confirmacao_tecnica_cron() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('confirmacao-tecnica-daily', '0 11 * * 1-5', 'SELECT public.confirmacao_tecnica_cron();');
  END IF;
END;
$$;
