-- SPEC 226: chuva das obras conferida todo dia no servidor e avisada em Pendências.
--
-- 1. obra_previsao_dia: quantos modelos de previsão indicam chuva em cada dia, por obra.
-- 2. Disparo diário da edge clima-obras-cron, antes da varredura da fila (6h25 UTC).
-- 3. Duas regras na fila: chuva provável (3 ou 4 modelos) e possível (2 modelos).

-- Só o servidor lê e grava, como em obra_resumo_semana: RLS ligada, sem policy e sem grant.
-- A coordenada fica gravada para a previsão de um endereço antigo não valer depois que a obra
-- muda de lugar.
CREATE TABLE public.obra_previsao_dia (
  obra_id       uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  empresa_id    uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  data          date NOT NULL,
  latitude      double precision NOT NULL,
  longitude     double precision NOT NULL,
  modelos_chuva smallint NOT NULL CHECK (modelos_chuva >= 0),
  modelos_total smallint NOT NULL CHECK (modelos_total >= modelos_chuva),
  chuva_mm      numeric NOT NULL DEFAULT 0,
  previsto_em   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (obra_id, data)
);

COMMENT ON TABLE public.obra_previsao_dia IS
  'SPEC 226. Acordo entre modelos de previsão por obra e dia, gravado pela edge clima-obras-cron. Fonte das pendências de chuva.';
COMMENT ON COLUMN public.obra_previsao_dia.modelos_chuva IS 'Quantos modelos indicam 5 mm ou mais no dia.';

CREATE INDEX idx_obra_previsao_dia_empresa ON public.obra_previsao_dia (empresa_id);

CREATE TRIGGER zz_mesma_empresa_obra_id BEFORE INSERT OR UPDATE ON public.obra_previsao_dia
  FOR EACH ROW EXECUTE FUNCTION public.tg_exigir_mesma_empresa('obra_id', 'obras', 'id');

ALTER TABLE public.obra_previsao_dia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.obra_previsao_dia FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.obra_previsao_dia TO service_role;

CREATE FUNCTION public.clima_obras_disparar()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_url text := public._cron_secret('app_supabase_url');
  v_key text := public._cron_secret('app_cron_secret');
BEGIN
  IF v_url IS NULL OR v_url = '' OR v_key IS NULL OR v_key = '' THEN
    RAISE NOTICE 'clima_obras_disparar: vault secrets ausentes, disparo pulado';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url     := v_url || '/functions/v1/clima-obras-cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
END;
$$;

REVOKE ALL ON FUNCTION public.clima_obras_disparar() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'clima-obras-daily') THEN
      PERFORM cron.unschedule('clima-obras-daily');
    END IF;
    -- 5h50 UTC: folga de 35 minutos até a varredura da fila.
    PERFORM cron.schedule('clima-obras-daily', '50 5 * * *', 'SELECT public.clima_obras_disparar();');
  END IF;
END;
$$;

-- Tipos separados por nível: quem dispensou "pode chover" ainda é avisado quando vira provável.
-- Urgente só até 3 dias à frente, que é até onde o acerto foi medido.
-- Previsão com mais de 36 horas não vale: sem rodada nova, a fila silencia.
-- Içamento fica de fora: o risco dele é vento, não chuva.
DO $fila$
DECLARE
  v_def text := pg_get_functiondef('public.agente_pendencias_detectar(uuid)'::regprocedure);
  v_de  text := $x$
  )
  SELECT DISTINCT ON (a.empresa_id, a.tipo || ':' || a.ref_id::text)$x$;
  v_novo text := $x$

    UNION ALL
    SELECT t.empresa_id,
      CASE WHEN pv.modelos_chuva >= 3 THEN 'clima_chuva_provavel' ELSE 'clima_chuva_possivel' END,
      'obra',
      CASE WHEN pv.modelos_chuva >= 3 AND pv.data <= h.d + 3 THEN 'high' ELSE 'medium' END,
      t.id, 'tarefa', o.projeto_id,
      CASE WHEN pv.modelos_chuva >= 3 THEN 'Chuva provável: ' ELSE 'Pode chover: ' END || t.titulo,
      (ARRAY['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'])[extract(dow FROM pv.data)::int + 1]
        || ', ' || to_char(pv.data, 'DD/MM') || ' · ' || o.nome || '. '
        || CASE WHEN pv.modelos_chuva >= 3 THEN 'Decida se mantém a etapa ou muda a data.'
                ELSE 'Acompanhe antes de confirmar a equipe.' END,
      jsonb_build_object('obra_nome', o.nome, 'sensivel_clima', t.sensivel_clima, 'data', pv.data,
        'modelos_chuva', pv.modelos_chuva, 'modelos_total', pv.modelos_total,
        'chuva_mm', pv.chuva_mm, 'previsto_em', pv.previsto_em),
      '/obras/' || o.id || '?tab=cronograma', NULL, pv.data
    FROM public.tarefas t
    JOIN public.obras o ON o.id = t.obra_id
    CROSS JOIN hoje h
    CROSS JOIN LATERAL (
      SELECT p.*
      FROM public.obra_previsao_dia p
      WHERE p.obra_id = o.id AND p.latitude = o.latitude AND p.longitude = o.longitude
        AND p.previsto_em > now() - interval '36 hours'
        AND p.modelos_chuva >= 2
        AND p.data >= GREATEST(h.d, t.data_inicio::date) AND p.data <= LEAST(h.d + 6, t.prazo::date)
      ORDER BY (p.modelos_chuva >= 3) DESC, p.data
      LIMIT 1
    ) pv
    WHERE t.sensivel_clima IS NOT NULL AND t.sensivel_clima <> 'icamento'
      AND COALESCE(t.status, '') <> 'concluida'
      AND t.data_inicio IS NOT NULL AND t.prazo IS NOT NULL
      AND o.deleted_at IS NULL AND o.status IN ('planejada', 'em_andamento')
      AND (p_empresa IS NULL OR t.empresa_id = p_empresa)$x$;
BEGIN
  IF (length(v_def) - length(replace(v_def, v_de, ''))) / length(v_de) <> 1 THEN
    RAISE EXCEPTION 'SPEC 226: não achei o fim da lista de regras em agente_pendencias_detectar';
  END IF;
  EXECUTE replace(v_def, v_de, v_novo || v_de);
END;
$fila$;
