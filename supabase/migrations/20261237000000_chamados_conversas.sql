-- Atendimento bidirecional (Onda 2): o feedback de feature_suggestions vira o chamado.
-- O estado de atendimento é independente do status_interno (desenvolvimento), que o
-- feedback-sync continua movendo. Toda mensagem nasce por RPC: autor, papel, empresa e
-- horário são definidos aqui, nunca pelo client.

-- ---------------------------------------------------------------------------
-- 1. Colunas do chamado.
-- ---------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.chamado_protocolo_seq;
REVOKE ALL ON SEQUENCE public.chamado_protocolo_seq FROM PUBLIC, anon, authenticated;

ALTER TABLE public.feature_suggestions
  ADD COLUMN IF NOT EXISTS protocolo TEXT,
  ADD COLUMN IF NOT EXISTS categoria TEXT,
  ADD COLUMN IF NOT EXISTS status_atendimento TEXT NOT NULL DEFAULT 'novo',
  ADD COLUMN IF NOT EXISTS prioridade TEXT NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS responsavel_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS origem TEXT NOT NULL DEFAULT 'app',
  ADD COLUMN IF NOT EXISTS primeira_resposta_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ultima_interacao_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS resolvido_em TIMESTAMPTZ;

-- Histórico: protocolo na ordem de criação, categoria a partir do tipo.
WITH antigos AS (
  SELECT id, created_at, row_number() OVER (ORDER BY created_at, id) AS n
  FROM public.feature_suggestions
  WHERE protocolo IS NULL
)
UPDATE public.feature_suggestions f
SET protocolo = 'CH-' || to_char(a.created_at, 'YYYY') || '-' || lpad(a.n::text, 6, '0'),
    categoria = f.tipo,
    ultima_interacao_em = f.created_at
FROM antigos a
WHERE a.id = f.id;

SELECT setval(
  'public.chamado_protocolo_seq',
  (SELECT count(*) FROM public.feature_suggestions) + 1,
  false
);

ALTER TABLE public.feature_suggestions
  ALTER COLUMN protocolo SET NOT NULL,
  ALTER COLUMN categoria SET NOT NULL,
  -- Default só para os tipos gerados tornarem a coluna opcional no insert; o trigger decide.
  ALTER COLUMN protocolo SET DEFAULT '',
  ALTER COLUMN categoria SET DEFAULT '';

ALTER TABLE public.feature_suggestions
  DROP CONSTRAINT IF EXISTS feature_suggestions_categoria_check,
  DROP CONSTRAINT IF EXISTS feature_suggestions_status_atendimento_check,
  DROP CONSTRAINT IF EXISTS feature_suggestions_prioridade_check,
  DROP CONSTRAINT IF EXISTS feature_suggestions_origem_check;

ALTER TABLE public.feature_suggestions
  ADD CONSTRAINT feature_suggestions_categoria_check
    CHECK (categoria IN ('bug', 'sugestao', 'duvida', 'financeiro', 'acesso', 'outro')),
  ADD CONSTRAINT feature_suggestions_status_atendimento_check
    CHECK (status_atendimento IN
      ('novo', 'em_atendimento', 'aguardando_cliente', 'aguardando_pilar', 'resolvido', 'encerrado')),
  ADD CONSTRAINT feature_suggestions_prioridade_check
    CHECK (prioridade IN ('baixa', 'normal', 'alta', 'urgente')),
  ADD CONSTRAINT feature_suggestions_origem_check
    CHECK (origem IN ('app', 'email', 'whatsapp', 'interno'));

CREATE UNIQUE INDEX IF NOT EXISTS feature_suggestions_protocolo_key
  ON public.feature_suggestions (protocolo);
CREATE INDEX IF NOT EXISTS feature_suggestions_responsavel_idx
  ON public.feature_suggestions (responsavel_id);
CREATE INDEX IF NOT EXISTS feature_suggestions_atendimento_idx
  ON public.feature_suggestions (status_atendimento, ultima_interacao_em DESC);

-- No insert o client não escolhe nada do atendimento: só a categoria.
CREATE OR REPLACE FUNCTION public.tg_chamado_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Com sessão de usuário, tudo que é do atendimento vem do servidor. Sem sessão
  -- (seed, importação pelo service role) os valores informados ficam.
  IF auth.uid() IS NOT NULL THEN
    NEW.protocolo := '';
    NEW.status_interno := 'novo';
    NEW.status_atendimento := 'novo';
    NEW.prioridade := 'normal';
    NEW.responsavel_id := NULL;
    NEW.origem := 'app';
    NEW.primeira_resposta_em := NULL;
    NEW.resolvido_em := NULL;
    NEW.created_at := now();
    NEW.ultima_interacao_em := now();
  END IF;

  IF coalesce(NEW.protocolo, '') = '' THEN
    NEW.protocolo := 'CH-' || to_char(now(), 'YYYY') || '-'
      || lpad(nextval('public.chamado_protocolo_seq')::text, 6, '0');
  END IF;
  NEW.categoria := coalesce(nullif(NEW.categoria, ''), NEW.tipo);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_chamado_defaults() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS chamado_defaults ON public.feature_suggestions;
CREATE TRIGGER chamado_defaults
  BEFORE INSERT ON public.feature_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.tg_chamado_defaults();
-- Protocolo e categoria não têm default válido: o trigger vale também em carga com
-- session_replication_role = replica (restore, fixtures).
ALTER TABLE public.feature_suggestions ENABLE ALWAYS TRIGGER chamado_defaults;

-- No update (só ultra admin e service role chegam aqui): identidade do chamado não muda,
-- o responsável é da Pilar e o horário de resolução acompanha o status.
CREATE OR REPLACE FUNCTION public.tg_chamado_protege()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  NEW.protocolo := OLD.protocolo;
  NEW.created_at := OLD.created_at;

  IF NEW.responsavel_id IS DISTINCT FROM OLD.responsavel_id
     AND NEW.responsavel_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.responsavel_id AND role = 'ultra_admin') THEN
    RAISE EXCEPTION 'Responsável precisa ser da equipe Pilar' USING ERRCODE = '22023';
  END IF;

  IF NEW.status_atendimento IS DISTINCT FROM OLD.status_atendimento THEN
    IF NEW.status_atendimento IN ('resolvido', 'encerrado') THEN
      NEW.resolvido_em := coalesce(OLD.resolvido_em, now());
    ELSE
      NEW.resolvido_em := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_chamado_protege() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS chamado_protege ON public.feature_suggestions;
CREATE TRIGGER chamado_protege
  BEFORE UPDATE ON public.feature_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.tg_chamado_protege();

-- O autor passa a acompanhar os próprios chamados, enquanto seguir na mesma empresa.
DROP POLICY IF EXISTS "Feature Suggestions Select Own" ON public.feature_suggestions;
CREATE POLICY "Feature Suggestions Select Own" ON public.feature_suggestions
  FOR SELECT TO authenticated USING (
    created_by = (SELECT auth.uid())
    AND empresa_id IS NOT DISTINCT FROM (SELECT public.my_empresa_id())
  );

-- ---------------------------------------------------------------------------
-- 2. Mensagens: append-only.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.feature_suggestion_mensagens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chamado_id UUID NOT NULL REFERENCES public.feature_suggestions(id) ON DELETE CASCADE,
  autor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  tipo_autor TEXT NOT NULL CHECK (tipo_autor IN ('cliente', 'pilar')),
  conteudo TEXT NOT NULL CHECK (length(trim(conteudo)) > 0 AND length(conteudo) <= 5000),
  visibilidade TEXT NOT NULL DEFAULT 'publica' CHECK (visibilidade IN ('publica', 'interna')),
  anexos JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(anexos) = 'array' AND jsonb_array_length(anexos) <= 5),
  -- Chave do client para o retry não duplicar a mensagem.
  client_msg_id UUID,
  -- Reservado para o envio por e-mail (Resend): só o service role preenche.
  notificado_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT feature_suggestion_mensagens_interna_e_da_pilar
    CHECK (visibilidade = 'publica' OR tipo_autor = 'pilar')
);

CREATE INDEX IF NOT EXISTS feature_suggestion_mensagens_chamado_idx
  ON public.feature_suggestion_mensagens (chamado_id, created_at);
CREATE INDEX IF NOT EXISTS feature_suggestion_mensagens_autor_idx
  ON public.feature_suggestion_mensagens (autor_id);
CREATE UNIQUE INDEX IF NOT EXISTS feature_suggestion_mensagens_client_msg_key
  ON public.feature_suggestion_mensagens (chamado_id, autor_id, client_msg_id)
  WHERE client_msg_id IS NOT NULL;

ALTER TABLE public.feature_suggestion_mensagens ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.feature_suggestion_mensagens FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.feature_suggestion_mensagens TO authenticated;

DROP POLICY IF EXISTS "Chamado mensagens: ler" ON public.feature_suggestion_mensagens;
CREATE POLICY "Chamado mensagens: ler" ON public.feature_suggestion_mensagens
  FOR SELECT TO authenticated USING (
    (SELECT public.is_ultra_admin())
    OR (
      visibilidade = 'publica'
      AND EXISTS (
        SELECT 1 FROM public.feature_suggestions f
        WHERE f.id = chamado_id
          AND f.created_by = (SELECT auth.uid())
          AND f.empresa_id IS NOT DISTINCT FROM (SELECT public.my_empresa_id())
      )
    )
  );

-- Nem o service role reescreve o que foi dito: só marca o envio e solta o autor excluído.
CREATE OR REPLACE FUNCTION public.tg_chamado_mensagem_imutavel()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF (to_jsonb(NEW) - 'notificado_em' - 'autor_id') IS DISTINCT FROM (to_jsonb(OLD) - 'notificado_em' - 'autor_id')
     OR (NEW.autor_id IS DISTINCT FROM OLD.autor_id AND NEW.autor_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Mensagem de chamado não pode ser alterada' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_chamado_mensagem_imutavel() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS chamado_mensagem_imutavel ON public.feature_suggestion_mensagens;
CREATE TRIGGER chamado_mensagem_imutavel
  BEFORE UPDATE ON public.feature_suggestion_mensagens
  FOR EACH ROW EXECUTE FUNCTION public.tg_chamado_mensagem_imutavel();

-- ---------------------------------------------------------------------------
-- 3. Única porta de escrita.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.chamado_responder(
  p_chamado_id    uuid,
  p_conteudo      text,
  p_visibilidade  text DEFAULT 'publica',
  p_anexos        jsonb DEFAULT '[]'::jsonb,
  p_client_msg_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_chamado public.feature_suggestions%ROWTYPE;
  v_pilar   boolean;
  v_anexos  jsonb := coalesce(p_anexos, '[]'::jsonb);
  v_id      uuid;
  v_destinatarios uuid[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessão obrigatória' USING ERRCODE = '42501';
  END IF;

  -- Lock: duas respostas ao mesmo tempo não disputam o status.
  SELECT * INTO v_chamado FROM public.feature_suggestions WHERE id = p_chamado_id FOR UPDATE;

  -- is_ultra_admin() exige MFA (aal2). Ultra admin respondendo o próprio chamado sem
  -- MFA é tratado como cliente.
  v_pilar := public.is_ultra_admin();

  IF v_chamado.id IS NULL OR NOT (
    v_pilar OR (
      v_chamado.created_by = v_uid
      AND v_chamado.empresa_id IS NOT DISTINCT FROM public.my_empresa_id()
    )
  ) THEN
    RAISE EXCEPTION 'Chamado não encontrado' USING ERRCODE = '42501';
  END IF;

  IF p_visibilidade IS NULL OR p_visibilidade NOT IN ('publica', 'interna') THEN
    RAISE EXCEPTION 'Visibilidade inválida' USING ERRCODE = '22023';
  END IF;
  IF p_visibilidade = 'interna' AND NOT v_pilar THEN
    RAISE EXCEPTION 'Apenas a equipe Pilar cria nota interna' USING ERRCODE = '42501';
  END IF;

  IF p_client_msg_id IS NOT NULL THEN
    SELECT id INTO v_id FROM public.feature_suggestion_mensagens
    WHERE chamado_id = p_chamado_id AND autor_id = v_uid AND client_msg_id = p_client_msg_id;
    IF v_id IS NOT NULL THEN
      RETURN v_id;
    END IF;
  END IF;

  IF NOT v_pilar THEN
    IF v_chamado.status_atendimento = 'encerrado' THEN
      RAISE EXCEPTION 'Chamado encerrado' USING ERRCODE = '22023';
    END IF;
    IF (SELECT count(*) FROM public.feature_suggestion_mensagens
        WHERE autor_id = v_uid AND created_at > now() - interval '1 hour') >= 30 THEN
      RAISE EXCEPTION 'Muitas mensagens em pouco tempo. Tente de novo mais tarde.' USING ERRCODE = '54000';
    END IF;
  END IF;

  -- Anexo: objeto do bucket privado feedback-prints, sempre na pasta de quem envia.
  IF jsonb_typeof(v_anexos) <> 'array' OR jsonb_array_length(v_anexos) > 5
     OR pg_column_size(v_anexos) > 4096
     OR EXISTS (
       SELECT 1 FROM jsonb_array_elements(v_anexos) a
       WHERE jsonb_typeof(a) <> 'object'
          OR coalesce(a ->> 'path', '') !~ ('^' || v_uid::text || '/[A-Za-z0-9_-]+\.(png|jpg|webp)$')
     ) THEN
    RAISE EXCEPTION 'Anexo inválido' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.feature_suggestion_mensagens
    (chamado_id, autor_id, tipo_autor, conteudo, visibilidade, anexos, client_msg_id)
  VALUES
    (p_chamado_id, v_uid, CASE WHEN v_pilar THEN 'pilar' ELSE 'cliente' END,
     trim(p_conteudo), p_visibilidade, v_anexos, p_client_msg_id)
  RETURNING id INTO v_id;

  -- Nota interna não mexe em status nem avisa ninguém.
  IF p_visibilidade = 'interna' THEN
    RETURN v_id;
  END IF;

  UPDATE public.feature_suggestions
  SET status_atendimento = CASE WHEN v_pilar THEN 'aguardando_cliente' ELSE 'aguardando_pilar' END,
      ultima_interacao_em = now(),
      primeira_resposta_em = CASE
        WHEN v_pilar THEN coalesce(primeira_resposta_em, now())
        ELSE primeira_resposta_em
      END
  WHERE id = p_chamado_id;

  -- Aviso no sino, sem o conteúdo da mensagem. referencia_id é a mensagem: cada
  -- resposta avisa uma vez.
  BEGIN
    IF v_chamado.empresa_id IS NOT NULL THEN
      IF v_pilar THEN
        v_destinatarios := ARRAY[v_chamado.created_by];
      ELSE
        SELECT array_agg(id) INTO v_destinatarios FROM public.profiles WHERE role = 'ultra_admin';
      END IF;

      IF NOT (v_pilar AND v_chamado.created_by = v_uid) THEN
        PERFORM public.notificar(
          v_chamado.empresa_id, v_destinatarios,
          CASE WHEN v_pilar THEN 'chamado_resposta' ELSE 'chamado_resposta_cliente' END,
          'sistema', 'high',
          CASE WHEN v_pilar THEN 'Nova resposta no chamado ' ELSE 'Cliente respondeu o chamado ' END
            || v_chamado.protocolo,
          'Abra o chamado para ler a mensagem.',
          'feature_suggestion_mensagens', v_id,
          CASE WHEN v_pilar
            THEN '/meus-chamados?chamado=' || p_chamado_id
            ELSE '/ultra-admin?tab=feedback&chamado=' || p_chamado_id
          END
        );
      END IF;
    END IF;
  EXCEPTION WHEN others THEN
    RAISE WARNING 'chamado_responder: falha ao notificar (%)', sqlerrm;
  END;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.chamado_responder(uuid, text, text, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chamado_responder(uuid, text, text, jsonb, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Anexo de resposta pública: o autor do chamado lê, mesmo na pasta de quem enviou.
--    A leitura segue por URL assinada com expiração (bucket privado).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Feedback print: ler anexo do chamado" ON storage.objects;
CREATE POLICY "Feedback print: ler anexo do chamado"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'feedback-prints'
    AND EXISTS (
      -- O RLS de feature_suggestion_mensagens já limita ao que o usuário pode ler.
      SELECT 1 FROM public.feature_suggestion_mensagens m
      WHERE m.anexos @> jsonb_build_array(jsonb_build_object('path', storage.objects.name))
    )
  );
