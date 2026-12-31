-- Histórico de conversas dos Agentes: fixar no topo e ordenar pela última mensagem.
-- `updated_at` não serve para ordenar: renomear ou fixar também o muda.

ALTER TABLE public.chat_sessions
  ADD COLUMN fixada_em timestamptz,
  ADD COLUMN ultima_mensagem_em timestamptz NOT NULL DEFAULT now();

UPDATE public.chat_sessions s
SET ultima_mensagem_em = COALESCE(
  (SELECT max(m.created_at) FROM public.chat_messages m WHERE m.session_id = s.id), s.created_at);

CREATE INDEX idx_chat_sessions_historico
  ON public.chat_sessions(user_id, ultima_mensagem_em DESC);

-- INVOKER: quem insere a mensagem já é o dono da conversa (RLS) ou o service_role.
CREATE FUNCTION public.tg_chat_sessao_ultima_mensagem()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  UPDATE public.chat_sessions SET ultima_mensagem_em = NEW.created_at WHERE id = NEW.session_id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_chat_sessao_ultima_mensagem() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_chat_messages_ultima_mensagem
  AFTER INSERT ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.tg_chat_sessao_ultima_mensagem();

COMMENT ON COLUMN public.chat_sessions.fixada_em IS 'Quando a pessoa fixou a conversa no topo do histórico; nulo = não fixada.';
COMMENT ON COLUMN public.chat_sessions.ultima_mensagem_em IS 'Data da última mensagem, mantida por trigger. Ordena o histórico.';
