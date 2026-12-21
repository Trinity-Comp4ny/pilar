-- SPEC 176 (F1): base completa de composições do SINAPI, para a estimativa por escopo buscar serviços.
--
-- Uma linha por composição e regime, com o custo das UFs num jsonb ({"SP": 123.45}): cerca de 21 mil linhas em vez
-- das 456 mil de uma linha por UF. Só o mês mais recente fica (a versão da estimativa guarda o preço que usou).
-- Global como o sinapi_precos_insumo: só o ultra admin escreve, toda empresa lê. UF sem custo não entra no jsonb.

CREATE TABLE public.sinapi_composicoes (
  codigo        integer NOT NULL CHECK (codigo > 0),
  regime        text NOT NULL CHECK (regime IN ('onerado', 'desonerado')),
  mes_base      date NOT NULL CHECK (mes_base = date_trunc('month', mes_base)::date),
  grupo         text NOT NULL CHECK (length(grupo) <= 200),
  descricao     text NOT NULL CHECK (length(btrim(descricao)) > 0 AND length(descricao) <= 600),
  unidade       text NOT NULL CHECK (length(btrim(unidade)) > 0 AND length(unidade) <= 20),
  custos        jsonb NOT NULL CHECK (jsonb_typeof(custos) = 'object'),
  fonte         text NOT NULL CHECK (length(btrim(fonte)) > 0 AND length(fonte) <= 200),
  importado_por uuid DEFAULT auth.uid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  -- Descrição em minúsculas e sem acento, para a busca.
  busca         text GENERATED ALWAYS AS (
    lower(translate(descricao, 'ÁÀÂÃÄÉÊÈÍÌÓÒÔÕÖÚÙÜÇáàâãäéêèíìóòôõöúùüç', 'AAAAAEEEIIOOOOOUUUCaaaaaeeeiiooooouuuc'))
  ) STORED,
  PRIMARY KEY (codigo, regime)
);

COMMENT ON TABLE public.sinapi_composicoes IS
  'SPEC 176: composições do SINAPI do mês mais recente, custo por UF em jsonb. Global: só o ultra admin escreve.';

CREATE INDEX sinapi_composicoes_busca_idx ON public.sinapi_composicoes USING gin (busca public.gin_trgm_ops);

ALTER TABLE public.sinapi_composicoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sinapi_composicoes FROM anon;

CREATE POLICY sinapi_composicoes_select ON public.sinapi_composicoes
  FOR SELECT TO authenticated USING (true);
CREATE POLICY sinapi_composicoes_insert ON public.sinapi_composicoes
  FOR INSERT TO authenticated WITH CHECK (public.is_ultra_admin());
CREATE POLICY sinapi_composicoes_update ON public.sinapi_composicoes
  FOR UPDATE TO authenticated USING (public.is_ultra_admin()) WITH CHECK (public.is_ultra_admin());
CREATE POLICY sinapi_composicoes_delete ON public.sinapi_composicoes
  FOR DELETE TO authenticated USING (public.is_ultra_admin());

-- Busca por código ou por palavras (todas precisam aparecer). `valor` vem nulo quando a UF não tem custo.
CREATE FUNCTION public.buscar_composicoes_sinapi(
  p_termo text,
  p_uf text,
  p_regime text,
  p_limite integer DEFAULT 30
)
RETURNS TABLE (codigo integer, descricao text, unidade text, grupo text, mes_base date, valor numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH termo AS (
    SELECT lower(translate(btrim(p_termo), 'ÁÀÂÃÄÉÊÈÍÌÓÒÔÕÖÚÙÜÇáàâãäéêèíìóòôõöúùüç', 'AAAAAEEEIIOOOOOUUUCaaaaaeeeiiooooouuuc')) AS t
  ),
  palavras AS (
    SELECT array_agg('%' || replace(replace(replace(p, '\', '\\'), '%', '\%'), '_', '\_') || '%') AS padroes
    FROM termo, regexp_split_to_table(termo.t, '\s+') AS p
    WHERE p <> ''
  )
  SELECT c.codigo, c.descricao, c.unidade, c.grupo, c.mes_base, (c.custos ->> p_uf)::numeric
  FROM public.sinapi_composicoes c, termo, palavras
  WHERE c.regime = p_regime
    AND palavras.padroes IS NOT NULL
    AND (c.busca LIKE ALL (palavras.padroes) OR c.codigo::text = termo.t)
  ORDER BY (c.codigo::text = termo.t) DESC, length(c.descricao), c.codigo
  LIMIT least(greatest(coalesce(p_limite, 30), 1), 100)
$$;

REVOKE ALL ON FUNCTION public.buscar_composicoes_sinapi(text, text, text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.buscar_composicoes_sinapi(text, text, text, integer) TO authenticated;
