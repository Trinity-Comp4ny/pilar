-- Resposta da Pilar num chamado sai por e-mail para quem abriu (Onda 5).
--
-- O aviso 'chamado_resposta' é da categoria 'sistema', que vem sem e-mail por padrão, então o
-- cliente só via o sino. Segue a regra do ciclo imediato: sai se o aviso ficar 5 minutos sem
-- leitura, e quem desligou o e-mail de 'sistema' continua sem receber. O corpo não leva o texto
-- da conversa. O lado da equipe já recebe pelo gatilho de avisos ao ultra admin.

BEGIN;

CREATE OR REPLACE FUNCTION public.notificacoes_pendentes_email(p_modo text, p_ids uuid[] DEFAULT NULL)
RETURNS TABLE (
  destinatario_id uuid,
  email           text,
  nome            text,
  empresa_id      uuid,
  notificacao_id  uuid,
  categoria       text,
  severidade      text,
  titulo          text,
  mensagem        text,
  link            text,
  created_at      timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_modo NOT IN ('imediato', 'semanal', 'mencao') THEN
    RAISE EXCEPTION 'modo inválido: % (use imediato, semanal ou mencao)', p_modo;
  END IF;

  RETURN QUERY
  SELECT
    n.destinatario_id,
    COALESCE(p.email, u.email)::text AS email,
    COALESCE(NULLIF(btrim(p.nome), ''), NULLIF(btrim(p.first_name), ''))::text AS nome,
    n.empresa_id,
    n.id AS notificacao_id,
    n.categoria,
    n.severidade,
    n.titulo,
    n.mensagem,
    n.link,
    n.created_at
  FROM public.notificacoes n
  JOIN public.profiles p ON p.id = n.destinatario_id
  LEFT JOIN auth.users u ON u.id = n.destinatario_id
  LEFT JOIN public.notificacao_preferencias np
         ON np.user_id = n.destinatario_id AND np.categoria = n.categoria
  WHERE n.email_enviado_em IS NULL
    -- SPEC 159: alerta de acesso novo sai mesmo lido no app (quem invadiu poderia marcar como lida).
    AND (n.lido_em IS NULL OR n.tipo = 'acesso_novo')
    AND n.arquivada_em IS NULL
    AND (n.expires_at IS NULL OR n.expires_at > now())
    AND (p_ids IS NULL OR n.id = ANY(p_ids))
    -- o destinatário ainda pertence à empresa da notificação
    AND p.empresa_id = n.empresa_id
    -- preferência explícita manda; sem linha, menção e resposta de chamado saem e o resto segue o padrão
    -- alerta de acesso novo ignora a preferência: é segurança da conta, não aviso de trabalho
    AND (n.tipo = 'acesso_novo' OR COALESCE(np.email, n.tipo IN ('mencao_comentario', 'chamado_resposta') OR public.notificacao_email_padrao(n.categoria)))
    AND COALESCE(p.email, u.email) IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.email_supressoes s
       WHERE s.email = lower(COALESCE(p.email, u.email))
    )
    AND CASE p_modo
      WHEN 'mencao' THEN
        n.tipo = 'mencao_comentario'
        AND n.created_at >= now() - interval '48 hours'
      WHEN 'imediato' THEN
        (n.severidade IN ('high', 'critical') OR n.tipo = 'mencao_comentario')
        AND (n.created_at <= now() - interval '5 minutes' OR n.tipo = 'acesso_novo')
        -- SPEC 104: alerta com mais de 48h não é mais "imediato".
        AND n.created_at >= now() - interval '48 hours'
      ELSE
        n.created_at >= now() - interval '7 days'
    END
  ORDER BY n.destinatario_id, n.categoria, n.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.notificacoes_pendentes_email(text, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notificacoes_pendentes_email(text, uuid[]) TO service_role;

COMMIT;
