-- ============================================================================
-- Notificação do sistema (Web Push): a notificação da central também aparece
-- na Central de Notificações do computador e do celular, mesmo com o Pilar
-- fechado. Mesmo desenho do e-mail (SPEC 096): `notificacoes` é a fonte, quem
-- recebe já foi decidido por `notificar()`. Aqui só entram três peças:
--
--   1. push_inscricoes      os aparelhos de cada usuário (um por navegador).
--   2. preferência `push`   por categoria, em notificacao_preferencias.
--   3. gatilho de disparo   depois do INSERT em notificacoes, chama a edge
--                           function `notificacoes-push` com os ids elegíveis.
--
-- Sem RPC nova para authenticated: o cliente grava e apaga o próprio aparelho
-- pela RLS da tabela. As funções novas são de gatilho ou de service role.
-- ============================================================================

-- =============================================
-- 1. Aparelhos inscritos
-- =============================================

CREATE TABLE IF NOT EXISTS public.push_inscricoes (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  empresa_id    uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  -- URL do serviço de push do navegador (Google, Mozilla, Apple). Identifica o aparelho.
  endpoint      text NOT NULL UNIQUE CHECK (endpoint ~ '^https://'),
  p256dh        text NOT NULL,
  auth          text NOT NULL,
  -- Rótulo para o usuário reconhecer o aparelho ("Chrome no Mac"), sem fingerprint.
  aparelho      text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  ultimo_envio  timestamptz
);

COMMENT ON TABLE public.push_inscricoes IS
  'Aparelhos que recebem a notificação do sistema (Web Push). Um por navegador; o endpoint é único. Escrito pelo próprio usuário via RLS; o envio é da edge function notificacoes-push.';

CREATE INDEX IF NOT EXISTS idx_push_inscricoes_user ON public.push_inscricoes (user_id);
CREATE INDEX IF NOT EXISTS idx_push_inscricoes_empresa ON public.push_inscricoes (empresa_id);

ALTER TABLE public.push_inscricoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY push_inscricoes_select ON public.push_inscricoes
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) AND empresa_id = public.get_user_empresa_id());

CREATE POLICY push_inscricoes_insert ON public.push_inscricoes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND empresa_id = public.get_user_empresa_id());

CREATE POLICY push_inscricoes_delete ON public.push_inscricoes
  FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

-- Sem UPDATE pelo cliente: trocar a chave é apagar e inscrever de novo. O Supabase
-- concede ALL a authenticated por padrão, então revoga antes de dar só o necessário.
REVOKE ALL ON public.push_inscricoes FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.push_inscricoes TO authenticated;
GRANT ALL ON public.push_inscricoes TO service_role;

-- O mesmo navegador passa de uma conta para outra (computador do escritório).
-- O endpoint é do navegador, não da pessoa: quem se inscreve por último fica com
-- ele, senão a conta anterior seguiria recebendo aviso naquela tela. A RLS não
-- deixa o usuário apagar a linha do colega, então o gatilho faz isso como owner.
CREATE OR REPLACE FUNCTION public.tg_push_inscricao_endpoint_unico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.push_inscricoes WHERE endpoint = NEW.endpoint;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_push_inscricao_endpoint_unico() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_push_inscricao_endpoint_unico
  BEFORE INSERT ON public.push_inscricoes
  FOR EACH ROW EXECUTE FUNCTION public.tg_push_inscricao_endpoint_unico();

-- =============================================
-- 2. Preferência do canal push por categoria
--    NULL = nunca escolheu, vale o padrão: tudo menos tarefa (muda o tempo
--    todo e viraria barulho). Menção sempre chega, como no e-mail.
-- =============================================

ALTER TABLE public.notificacao_preferencias
  ADD COLUMN IF NOT EXISTS push boolean;

COMMENT ON COLUMN public.notificacao_preferencias.push IS
  'Canal notificação do sistema (Web Push) por categoria. NULL = sem escolha explícita, vale notificacao_push_padrao(categoria).';

CREATE OR REPLACE FUNCTION public.notificacao_push_padrao(p_categoria text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT p_categoria <> 'tarefa';
$$;

REVOKE ALL ON FUNCTION public.notificacao_push_padrao(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notificacao_push_padrao(text) TO authenticated, service_role;

-- =============================================
-- 3. Quais notificações recém-criadas saem por push.
--    Chamada pelo gatilho (roda como owner) e testada em pgTAP. Sem GRANT
--    para authenticated: lê preferência e aparelho de qualquer usuário.
-- =============================================

CREATE OR REPLACE FUNCTION public.notificacoes_elegiveis_push(p_ids uuid[])
RETURNS uuid[]
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(n.id ORDER BY n.created_at), '{}'::uuid[])
    FROM public.notificacoes n
    LEFT JOIN public.notificacao_preferencias np
           ON np.user_id = n.destinatario_id AND np.categoria = n.categoria
   WHERE n.id = ANY (p_ids)
     AND n.lido_em IS NULL
     AND n.arquivada_em IS NULL
     AND (n.expires_at IS NULL OR n.expires_at > now())
     -- desligou a categoria no sino: não gera nem push
     AND COALESCE(np.in_app, true)
     AND COALESCE(np.push, n.tipo = 'mencao_comentario' OR public.notificacao_push_padrao(n.categoria))
     AND EXISTS (
       SELECT 1 FROM public.push_inscricoes pi
        WHERE pi.user_id = n.destinatario_id AND pi.empresa_id = n.empresa_id
     );
$$;

REVOKE ALL ON FUNCTION public.notificacoes_elegiveis_push(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notificacoes_elegiveis_push(uuid[]) TO service_role;

-- =============================================
-- 4. Disparo: um POST por comando INSERT (não por linha). Um aviso para a
--    equipe toda vira uma chamada só. Falha de rede nunca derruba o INSERT:
--    a notificação continua no sino, só não sai no aparelho.
-- =============================================

CREATE OR REPLACE FUNCTION public.tg_notificacoes_push_disparar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'vault'
AS $$
DECLARE
  v_ids uuid[];
  v_url text;
  v_key text;
BEGIN
  -- Ninguém com aparelho inscrito (o caso comum hoje): sai sem custo.
  IF NOT EXISTS (SELECT 1 FROM public.push_inscricoes) THEN
    RETURN NULL;
  END IF;

  SELECT public.notificacoes_elegiveis_push(array_agg(id)) INTO v_ids FROM novas;
  IF v_ids IS NULL OR array_length(v_ids, 1) IS NULL THEN
    RETURN NULL;
  END IF;

  v_url := public._cron_secret('app_supabase_url');
  v_key := public._cron_secret('app_cron_secret');

  -- Dev local sem secrets: no-op silencioso, igual aos crons de e-mail.
  IF v_url IS NULL OR v_url = '' OR v_key IS NULL OR v_key = '' THEN
    RAISE NOTICE 'tg_notificacoes_push_disparar: vault secrets ausentes, push pulado';
    RETURN NULL;
  END IF;

  BEGIN
    PERFORM net.http_post(
      url     := v_url || '/functions/v1/notificacoes-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_key
      ),
      body    := jsonb_build_object('ids', to_jsonb(v_ids)),
      timeout_milliseconds := 30000
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'tg_notificacoes_push_disparar: % (%)', SQLERRM, SQLSTATE;
  END;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_notificacoes_push_disparar() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notificacoes_push_disparar ON public.notificacoes;
CREATE TRIGGER trg_notificacoes_push_disparar
  AFTER INSERT ON public.notificacoes
  REFERENCING NEW TABLE AS novas
  FOR EACH STATEMENT EXECUTE FUNCTION public.tg_notificacoes_push_disparar();
