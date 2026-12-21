-- Histórico de mudanças do chamado: cada troca de status de atendimento (e de responsável
-- e prioridade, que só a equipe vê) vira um evento append-only. É a fonte para medir
-- reaberturas: antes, reabrir só zerava resolvido_em e não deixava rastro.
-- Os eventos nascem por trigger, nunca pelo client.

CREATE TABLE IF NOT EXISTS public.feature_suggestion_eventos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chamado_id UUID NOT NULL REFERENCES public.feature_suggestions(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('status', 'responsavel', 'prioridade')),
  de TEXT,
  para TEXT,
  -- Saiu de resolvido/encerrado para um estado aberto.
  reabertura BOOLEAN NOT NULL DEFAULT false,
  autor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  -- 'sistema' = mudança sem sessão (importação, service role).
  tipo_autor TEXT NOT NULL CHECK (tipo_autor IN ('cliente', 'pilar', 'sistema')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT feature_suggestion_eventos_reabertura_so_status
    CHECK (NOT reabertura OR tipo = 'status')
);

CREATE INDEX IF NOT EXISTS feature_suggestion_eventos_chamado_idx
  ON public.feature_suggestion_eventos (chamado_id, created_at);
CREATE INDEX IF NOT EXISTS feature_suggestion_eventos_autor_idx
  ON public.feature_suggestion_eventos (autor_id);
CREATE INDEX IF NOT EXISTS feature_suggestion_eventos_reabertura_idx
  ON public.feature_suggestion_eventos (created_at) WHERE reabertura;

ALTER TABLE public.feature_suggestion_eventos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.feature_suggestion_eventos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.feature_suggestion_eventos TO authenticated;

-- Equipe Pilar (com MFA) vê tudo. O autor do chamado vê só as mudanças de status:
-- responsável e prioridade são da triagem interna.
DROP POLICY IF EXISTS "Chamado eventos: ler" ON public.feature_suggestion_eventos;
CREATE POLICY "Chamado eventos: ler" ON public.feature_suggestion_eventos
  FOR SELECT TO authenticated USING (
    (SELECT public.is_ultra_admin())
    OR (
      tipo = 'status'
      AND EXISTS (
        SELECT 1 FROM public.feature_suggestions f
        WHERE f.id = chamado_id
          AND f.created_by = (SELECT auth.uid())
          AND f.empresa_id IS NOT DISTINCT FROM (SELECT public.my_empresa_id())
      )
    )
  );

-- Append-only: nem o service role reescreve a história. Só solta o autor excluído.
CREATE OR REPLACE FUNCTION public.tg_chamado_evento_imutavel()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF (to_jsonb(NEW) - 'autor_id') IS DISTINCT FROM (to_jsonb(OLD) - 'autor_id')
     OR (NEW.autor_id IS DISTINCT FROM OLD.autor_id AND NEW.autor_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Evento de chamado não pode ser alterado' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_chamado_evento_imutavel() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS chamado_evento_imutavel ON public.feature_suggestion_eventos;
CREATE TRIGGER chamado_evento_imutavel
  BEFORE UPDATE ON public.feature_suggestion_eventos
  FOR EACH ROW EXECUTE FUNCTION public.tg_chamado_evento_imutavel();

-- Registra a mudança. AFTER UPDATE: o tg_chamado_protege (BEFORE) já ajustou o chamado.
CREATE OR REPLACE FUNCTION public.tg_chamado_registra_evento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_papel text := CASE
    WHEN auth.uid() IS NULL THEN 'sistema'
    WHEN public.is_ultra_admin() THEN 'pilar'
    ELSE 'cliente'
  END;
BEGIN
  IF NEW.status_atendimento IS DISTINCT FROM OLD.status_atendimento THEN
    INSERT INTO public.feature_suggestion_eventos
      (chamado_id, tipo, de, para, reabertura, autor_id, tipo_autor)
    VALUES (
      NEW.id, 'status', OLD.status_atendimento, NEW.status_atendimento,
      OLD.status_atendimento IN ('resolvido', 'encerrado')
        AND NEW.status_atendimento NOT IN ('resolvido', 'encerrado'),
      v_uid, v_papel
    );
  END IF;

  IF NEW.prioridade IS DISTINCT FROM OLD.prioridade THEN
    INSERT INTO public.feature_suggestion_eventos
      (chamado_id, tipo, de, para, autor_id, tipo_autor)
    VALUES (NEW.id, 'prioridade', OLD.prioridade, NEW.prioridade, v_uid, v_papel);
  END IF;

  IF NEW.responsavel_id IS DISTINCT FROM OLD.responsavel_id THEN
    INSERT INTO public.feature_suggestion_eventos
      (chamado_id, tipo, de, para, autor_id, tipo_autor)
    VALUES (NEW.id, 'responsavel', OLD.responsavel_id::text, NEW.responsavel_id::text, v_uid, v_papel);
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_chamado_registra_evento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS chamado_registra_evento ON public.feature_suggestions;
CREATE TRIGGER chamado_registra_evento
  AFTER UPDATE ON public.feature_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.tg_chamado_registra_evento();
-- Vale também em carga com session_replication_role = replica, como os demais triggers do chamado.
ALTER TABLE public.feature_suggestions ENABLE ALWAYS TRIGGER chamado_registra_evento;
