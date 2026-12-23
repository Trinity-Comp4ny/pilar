-- SPEC 210: ambientes lidos do projeto do cliente e conferidos por quem faz a proposta.
-- Tabela à parte, e não coluna em propostas: proposta_link_digest assina a linha inteira da proposta, e uma coluna nova
-- invalidaria os links já enviados. O PDF não é guardado.
CREATE TABLE public.proposta_projeto_lido (
  proposta_id uuid PRIMARY KEY REFERENCES public.propostas(id) ON DELETE CASCADE,
  empresa_id  uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  ambientes   jsonb NOT NULL CHECK (jsonb_typeof(ambientes) = 'array' AND pg_column_size(ambientes) <= 262144),
  lido_por    uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  lido_em     timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.proposta_projeto_lido IS
  'SPEC 210. Ambientes conferidos: [{nome, area, arquivo, folha}]. Uso interno: não vai ao cliente.';
CREATE INDEX idx_proposta_projeto_lido_empresa ON public.proposta_projeto_lido (empresa_id);
CREATE INDEX idx_proposta_projeto_lido_por ON public.proposta_projeto_lido (lido_por);

ALTER TABLE public.proposta_projeto_lido ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.proposta_projeto_lido FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.proposta_projeto_lido TO authenticated;
GRANT ALL ON public.proposta_projeto_lido TO service_role;
CREATE FUNCTION public.tg_proposta_projeto_lido_quem() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.lido_por := auth.uid();
  NEW.lido_em := now();
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.tg_proposta_projeto_lido_quem() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_proposta_projeto_lido_quem BEFORE INSERT OR UPDATE OF ambientes ON public.proposta_projeto_lido
  FOR EACH ROW EXECUTE FUNCTION public.tg_proposta_projeto_lido_quem();
CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR UPDATE OR DELETE ON public.proposta_projeto_lido
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();

CREATE POLICY proposta_projeto_lido_select ON public.proposta_projeto_lido FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id())
    AND (SELECT public.user_has_feature('propostas', 'viewer')));
CREATE POLICY proposta_projeto_lido_insert ON public.proposta_projeto_lido FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id())
    AND (SELECT public.user_has_feature('propostas', 'editor'))
    AND EXISTS (SELECT 1 FROM public.propostas p
                 WHERE p.id = proposta_id AND p.empresa_id = proposta_projeto_lido.empresa_id AND p.deleted_at IS NULL));
CREATE POLICY proposta_projeto_lido_update ON public.proposta_projeto_lido FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id())
    AND (SELECT public.user_has_feature('propostas', 'editor')))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id())
    AND EXISTS (SELECT 1 FROM public.propostas p
                 WHERE p.id = proposta_id AND p.empresa_id = proposta_projeto_lido.empresa_id AND p.deleted_at IS NULL));
