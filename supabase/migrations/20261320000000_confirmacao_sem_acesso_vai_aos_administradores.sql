-- Confirmação técnica que chega a alguém (complemento da SPEC 177).
-- 1. Responsável sem acesso à Pilar: a pergunta vai para os administradores (pedido_a nulo), que
--    respondem pelo que souberem. Um aviso por dia, não um por disciplina.
-- 2. "Manter prazo": quem edita o projeto pode recusar a previsão informada sem mudar a data.

CREATE OR REPLACE FUNCTION public.confirmacao_tecnica_gerar(p_empresa uuid DEFAULT NULL)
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
  v_emp     record;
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

  -- Quem ganhou acesso depois assume o pedido que estava com os administradores.
  FOR rec IN
    UPDATE public.disciplina_confirmacoes c
       SET pedido_a = resp.profile_id
      FROM public.projeto_disciplinas d
      JOIN public.projetos p ON p.id = d.projeto_id
      JOIN LATERAL (
        SELECT pr.id AS profile_id
        FROM public.projeto_disciplina_responsaveis r
        JOIN public.pessoas pe ON pe.id = r.pessoa_id AND pe.deleted_at IS NULL
        JOIN public.profiles pr ON pr.id = pe.profile_id AND pr.empresa_id = p.empresa_id AND pr.desativado_em IS NULL
        WHERE r.projeto_disciplina_id = d.id ORDER BY r.id LIMIT 1
      ) resp ON true
     WHERE d.id = c.disciplina_id AND c.origem = 'pilar' AND c.pedido_a IS NULL
       AND c.respondido_em IS NULL AND c.encerrado_em IS NULL
       AND (p_empresa IS NULL OR c.empresa_id = p_empresa)
       AND public.agente_servico_ativo(c.empresa_id, 'confirmacao_tecnica')
    RETURNING c.id, c.empresa_id, c.pedido_a, d.nome, p.nome AS projeto_nome
  LOOP
    PERFORM public.notificar(rec.empresa_id, ARRAY[rec.pedido_a], 'confirmacao_tecnica', 'disciplina', 'medium',
      'Como está ' || rec.nome || '?', rec.projeto_nome || '. Responda com um toque em Tarefas.',
      'disciplina_confirmacao', rec.id, '/gestao/tarefas');
  END LOOP;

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
      LEFT JOIN LATERAL (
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
    (SELECT DISTINCT ON (c.profile_id) c.*
    FROM candidatas c
    WHERE c.motivo IS NOT NULL AND c.profile_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.disciplina_confirmacoes x
        WHERE x.pedido_a = c.profile_id AND x.origem = 'pilar'
          AND (x.pedido_em AT TIME ZONE 'America/Sao_Paulo')::date = v_hoje)
    ORDER BY c.profile_id,
             CASE c.motivo WHEN 'arquivo_novo' THEN 0 WHEN 'prazo' THEN 1 ELSE 2 END,
             c.data_fim NULLS LAST, c.disciplina_id)
    UNION ALL
    SELECT c.* FROM candidatas c WHERE c.motivo IS NOT NULL AND c.profile_id IS NULL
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
      IF rec.profile_id IS NOT NULL THEN
        PERFORM public.notificar(rec.empresa_id, ARRAY[rec.profile_id], 'confirmacao_tecnica', 'disciplina', 'medium',
          'Como está ' || rec.nome || '?', rec.projeto_nome || '. Responda com um toque em Tarefas.',
          'disciplina_confirmacao', v_id, '/gestao/tarefas');
      END IF;
    END IF;
  END LOOP;

  -- Um resumo por dia aos administradores, não um aviso por disciplina.
  FOR v_emp IN
    SELECT c.empresa_id, count(*)::integer AS total
    FROM public.disciplina_confirmacoes c
    WHERE c.origem = 'pilar' AND c.pedido_a IS NULL AND c.respondido_em IS NULL AND c.encerrado_em IS NULL
      AND (p_empresa IS NULL OR c.empresa_id = p_empresa)
    GROUP BY c.empresa_id
    HAVING bool_or((c.pedido_em AT TIME ZONE 'America/Sao_Paulo')::date = v_hoje)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.notificacoes n
      WHERE n.empresa_id = v_emp.empresa_id AND n.referencia_tipo = 'confirmacao_sem_acesso'
        AND (n.created_at AT TIME ZONE 'America/Sao_Paulo')::date = v_hoje
    ) THEN
      PERFORM public.notificar(v_emp.empresa_id,
        ARRAY(SELECT pr.id FROM public.profiles pr
              WHERE pr.empresa_id = v_emp.empresa_id AND pr.role = 'admin' AND pr.desativado_em IS NULL),
        'confirmacao_tecnica', 'disciplina', 'medium',
        CASE WHEN v_emp.total = 1 THEN '1 disciplina para confirmar'
             ELSE v_emp.total || ' disciplinas para confirmar' END,
        'O responsável não tem acesso à Pilar. Responda em Pendências.',
        'confirmacao_sem_acesso', v_emp.empresa_id, '/agentes?aba=pendencias');
    END IF;
  END LOOP;
  RETURN v_criados;
END;
$$;

-- Previsão recusada: a resposta continua no histórico, a data não muda e a proposta some.
CREATE FUNCTION public.disciplina_previsao_recusar(p_confirmacao uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF seguranca.eh_app_externo() OR NOT public.user_has_feature('projetos', 'editor') THEN
    RAISE EXCEPTION 'previsão não encontrada ou sem permissão' USING ERRCODE = '42501';
  END IF;
  UPDATE public.disciplina_confirmacoes
     SET encerrado_em = now()
   WHERE id = p_confirmacao AND empresa_id = public.get_user_empresa_id()
     AND previsao IS NOT NULL AND previsao_aplicada_em IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'previsão não encontrada ou sem permissão' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.disciplina_previsao_recusar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.disciplina_previsao_recusar(uuid) TO authenticated;

COMMENT ON COLUMN public.disciplina_confirmacoes.encerrado_em IS
  'Sem resposta: pedido que perdeu o sentido. Com resposta: previsão informada que foi recusada.';

-- A leitura deixa de oferecer a previsão recusada.
DO $recusada$
DECLARE
  v_def text := pg_get_functiondef('public.disciplinas_evidencias(uuid)'::regprocedure);
  v_de  text := 'u.id, u.previsao,';
BEGIN
  IF position(v_de IN v_def) = 0 THEN
    RAISE EXCEPTION 'disciplinas_evidencias mudou: coluna de previsão não encontrada';
  END IF;
  EXECUTE replace(v_def, v_de, 'u.id, CASE WHEN u.encerrado_em IS NULL THEN u.previsao END,');
END;
$recusada$;
