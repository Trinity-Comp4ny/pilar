-- SPEC 180: retorno de propostas e sugestão para lead parado.
-- A Pilar calcula quando vale retomar o contato (3 e 7 dias úteis depois do envio) e a pessoa registra
-- o que aconteceu. Nada é enviado daqui. A regra vive numa view só: a lista e a fila leem o mesmo número.

ALTER TABLE public.propostas ADD COLUMN enviada_em timestamptz;
COMMENT ON COLUMN public.propostas.enviada_em IS
  'Último envio ao cliente. NULL quando a proposta foi enviada antes da SPEC 180 sem versão registrada: sem data, não há cadência.';

ALTER TABLE public.leads ADD COLUMN sugestao_dispensada_em timestamptz;
COMMENT ON COLUMN public.leads.sugestao_dispensada_em IS
  'Quando a pessoa dispensou a sugestão de próximo passo do lead parado. A sugestão volta depois do mesmo prazo de silêncio.';
-- leads é lida coluna a coluna (matriz de acesso a dinheiro): coluna nova precisa entrar no GRANT.
GRANT SELECT (sugestao_dispensada_em) ON public.leads TO authenticated;

-- Versão que já tinha envio registrado empresta a data; o resto fica sem, em vez de inventar.
-- Sem trigger de auditoria e de updated_at: é preenchimento, não edição de alguém.
ALTER TABLE public.propostas DISABLE TRIGGER USER;
UPDATE public.propostas p SET enviada_em = v.enviado_em
  FROM (SELECT proposta_id, max(enviado_em) AS enviado_em FROM public.proposta_versoes GROUP BY 1) v
 WHERE v.proposta_id = p.id AND v.enviado_em IS NOT NULL;
ALTER TABLE public.propostas ENABLE TRIGGER USER;

CREATE FUNCTION public.tg_proposta_marcar_envio() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'enviada' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'enviada') THEN
    NEW.enviada_em := now();
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.tg_proposta_marcar_envio() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_proposta_marcar_envio BEFORE INSERT OR UPDATE OF status ON public.propostas
  FOR EACH ROW EXECUTE FUNCTION public.tg_proposta_marcar_envio();

-- Mandar outra versão reinicia a contagem: o cliente recebeu coisa nova.
CREATE FUNCTION public.tg_proposta_versao_enviada() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.propostas SET enviada_em = NEW.enviado_em
   WHERE id = NEW.proposta_id AND empresa_id = NEW.empresa_id;
  RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.tg_proposta_versao_enviada() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_proposta_versao_enviada AFTER UPDATE OF enviado_em ON public.proposta_versoes
  FOR EACH ROW WHEN (NEW.enviado_em IS NOT NULL) EXECUTE FUNCTION public.tg_proposta_versao_enviada();

-- ---------------------------------------------------------------------------
-- O que aconteceu depois do envio
-- ---------------------------------------------------------------------------
CREATE TABLE public.proposta_retornos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  proposta_id uuid NOT NULL REFERENCES public.propostas(id) ON DELETE CASCADE,
  tipo        text NOT NULL CHECK (tipo IN ('contato', 'resposta')),
  canal       text NOT NULL CHECK (canal IN ('whatsapp', 'email', 'telefone', 'reuniao', 'outro')),
  texto       text NOT NULL DEFAULT '' CHECK (length(texto) <= 2000),
  autor_id    uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.proposta_retornos IS
  'SPEC 180. contato: alguém do escritório falou com o cliente. resposta: o cliente respondeu, e a cadência para.';
CREATE INDEX idx_proposta_retornos_proposta ON public.proposta_retornos (proposta_id, created_at DESC);
CREATE INDEX idx_proposta_retornos_empresa ON public.proposta_retornos (empresa_id);
CREATE INDEX idx_proposta_retornos_autor ON public.proposta_retornos (autor_id);

ALTER TABLE public.proposta_retornos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.proposta_retornos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.proposta_retornos TO authenticated;
GRANT ALL ON public.proposta_retornos TO service_role;
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR UPDATE OR DELETE ON public.proposta_retornos
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();

CREATE POLICY proposta_retornos_select ON public.proposta_retornos FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id())
    AND (SELECT public.user_has_feature('propostas', 'viewer')));
-- A proposta tem de ser da mesma empresa; a RLS de propostas já esconde a das outras.
CREATE POLICY proposta_retornos_insert ON public.proposta_retornos FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id())
    AND autor_id = (SELECT auth.uid())
    AND (SELECT public.user_has_feature('propostas', 'editor'))
    AND EXISTS (SELECT 1 FROM public.propostas p
                 WHERE p.id = proposta_id AND p.empresa_id = proposta_retornos.empresa_id AND p.deleted_at IS NULL));
CREATE POLICY proposta_retornos_delete ON public.proposta_retornos FOR DELETE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND autor_id = (SELECT auth.uid())
    AND (SELECT public.user_has_feature('propostas', 'editor')));

-- ---------------------------------------------------------------------------
-- A regra
-- ---------------------------------------------------------------------------
-- Segunda a sexta. Feriado não entra na conta: adiantar um lembrete em um dia não muda a decisão.
CREATE FUNCTION public.somar_dias_uteis(p_de date, p_dias integer) RETURNS date
LANGUAGE sql IMMUTABLE STRICT SET search_path = public AS $$
  SELECT d::date FROM generate_series(p_de + 1, p_de + p_dias * 2 + 5, interval '1 day') d
   WHERE extract(isodow FROM d) < 6 ORDER BY d OFFSET p_dias - 1 LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.somar_dias_uteis(date, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.somar_dias_uteis(date, integer) TO authenticated, service_role;

-- security_invoker: cada pessoa só vê as propostas que a RLS libera; o cron, dono, vê todas.
CREATE VIEW public.propostas_retorno WITH (security_invoker = true) AS
SELECT p.id AS proposta_id, p.empresa_id, p.enviada_em, r.contatos, r.ultimo_contato_em, r.respondida_em,
  CASE
    WHEN p.enviada_em IS NULL OR r.respondida_em IS NOT NULL OR r.contatos >= 2 THEN NULL
    WHEN r.contatos = 0 THEN public.somar_dias_uteis((p.enviada_em AT TIME ZONE 'America/Sao_Paulo')::date, 3)
    -- O segundo nunca cai em cima do primeiro, mesmo que o primeiro tenha atrasado.
    ELSE GREATEST(
      public.somar_dias_uteis((p.enviada_em AT TIME ZONE 'America/Sao_Paulo')::date, 7),
      public.somar_dias_uteis((r.ultimo_contato_em AT TIME ZONE 'America/Sao_Paulo')::date, 3))
  END AS retorno_em
FROM public.propostas p
CROSS JOIN LATERAL (
  SELECT count(*) FILTER (WHERE x.tipo = 'contato')::integer AS contatos,
         max(x.created_at) FILTER (WHERE x.tipo = 'contato') AS ultimo_contato_em,
         max(x.created_at) FILTER (WHERE x.tipo = 'resposta') AS respondida_em
    FROM public.proposta_retornos x
   WHERE x.proposta_id = p.id AND x.created_at >= p.enviada_em
) r
WHERE p.status = 'enviada' AND p.deleted_at IS NULL;
COMMENT ON VIEW public.propostas_retorno IS
  'SPEC 180. Uma linha por proposta enviada, com a data em que vale retomar o contato. NULL: respondida, dois contatos feitos ou envio sem data.';
REVOKE ALL ON public.propostas_retorno FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.propostas_retorno TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Entra na fila de pendências (SPEC 146) no dia do retorno
-- ---------------------------------------------------------------------------
DO $fila$
DECLARE
  v_def text := pg_get_functiondef('public.agente_pendencias_detectar(uuid)'::regprocedure);
  v_de  text := $x$
  )
  SELECT DISTINCT ON (a.empresa_id, a.tipo || ':' || a.ref_id::text)$x$;
  v_novo text := $x$

    UNION ALL
    SELECT p.empresa_id, 'proposta_retorno', 'comercial', 'high',
      p.id, 'proposta', NULL::uuid,
      'Retomar contato: ' || p.titulo,
      'Enviada em ' || to_char(r.enviada_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY')
        || CASE WHEN r.contatos = 0 THEN ', sem retorno registrado' ELSE ', um contato feito e sem resposta registrada' END,
      jsonb_build_object('proposta_titulo', p.titulo, 'enviada_em', r.enviada_em, 'contatos', r.contatos),
      '/gestao/propostas/' || p.id || '?retorno=1', NULL, r.retorno_em
    FROM public.propostas_retorno r
    JOIN public.propostas p ON p.id = r.proposta_id
    LEFT JOIN public.leads l ON l.id = p.lead_id AND l.deleted_at IS NULL
    CROSS JOIN hoje h
    WHERE r.retorno_em <= h.d AND (p.validade IS NULL OR p.validade >= h.d)
      -- O que a pessoa combinou com o lead manda mais que a regra.
      AND (l.proximo_passo_em IS NULL OR l.proximo_passo_em < h.d)
      AND (p_empresa IS NULL OR p.empresa_id = p_empresa)$x$;
BEGIN
  IF (length(v_def) - length(replace(v_def, v_de, ''))) / length(v_de) <> 1 THEN
    RAISE EXCEPTION 'SPEC 180: não achei o fim da lista de regras em agente_pendencias_detectar';
  END IF;
  EXECUTE replace(v_def, v_de, v_novo || v_de);
END;
$fila$;

-- ---------------------------------------------------------------------------
-- A leitura de leads passa pela view que mascara o dinheiro: a coluna nova entra no fim.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.leads_safe WITH (security_barrier = true) AS
SELECT l.id, l.empresa_id, l.created_by, l.nome, l.sobrenome, l.email, l.contato, l.status, l.origem,
  l.cliente_id, l.motivo_perda, l.convertido_em, l.responsavel_id, l.previsao_fechamento, l.empresa_lead,
  l.cnpj, l.notas, l.deleted_at, l.created_at, l.updated_at,
  public.can_view_financeiro() AS pode_ver_valor,
  CASE WHEN public.can_view_financeiro() THEN l.valor_estimado ELSE NULL::numeric END AS valor_estimado,
  l.etapa_id, l.proximo_passo, l.proximo_passo_em, l.sugestao_dispensada_em
FROM public.leads l
WHERE l.empresa_id = public.get_user_empresa_id() AND l.deleted_at IS NULL
  AND public.user_has_feature('leads', 'viewer');
