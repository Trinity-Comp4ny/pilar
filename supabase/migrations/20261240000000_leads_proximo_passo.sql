-- Próximo passo do lead (o que fazer e quando), mostrado no card e no painel.
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS proximo_passo text,
  ADD COLUMN IF NOT EXISTS proximo_passo_em date;

-- O SELECT de leads é por coluna (ADR 0046): coluna nova precisa de grant.
GRANT SELECT (proximo_passo, proximo_passo_em) ON public.leads TO authenticated;

CREATE OR REPLACE VIEW public.leads_safe WITH (security_barrier = true) AS
SELECT
  l.id,
  l.empresa_id,
  l.created_by,
  l.nome,
  l.sobrenome,
  l.email,
  l.contato,
  l.status,
  l.origem,
  l.cliente_id,
  l.motivo_perda,
  l.convertido_em,
  l.responsavel_id,
  l.previsao_fechamento,
  l.empresa_lead,
  l.cnpj,
  l.notas,
  l.deleted_at,
  l.created_at,
  l.updated_at,
  public.can_view_financeiro() AS pode_ver_valor,
  CASE WHEN public.can_view_financeiro() THEN l.valor_estimado END AS valor_estimado,
  l.etapa_id,
  l.proximo_passo,
  l.proximo_passo_em
FROM public.leads l
WHERE l.empresa_id = public.get_user_empresa_id()
  AND l.deleted_at IS NULL
  AND public.user_has_feature('leads', 'viewer');
