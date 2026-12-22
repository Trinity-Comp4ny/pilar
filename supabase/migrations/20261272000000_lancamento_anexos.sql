-- Anexos do lançamento (SPEC 199): nota fiscal, boleto e comprovante guardados na Pilar.
-- Exceção à regra de não guardar arquivo (DECISOES 2026-12-22): arquivo leve, 10 MB, sem depender do Drive.
--
-- grupo_parcela preenchido = o arquivo é da compra inteira (a nota) e aparece em todas as parcelas.
-- Sem ele, é só daquele lançamento (o comprovante da parcela 3).
CREATE TABLE public.lancamento_anexos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  tipo_lancamento text NOT NULL CHECK (tipo_lancamento IN ('receita', 'despesa')),
  lancamento_id uuid NOT NULL,
  grupo_parcela uuid REFERENCES public.grupos_parcela(id) ON DELETE SET NULL,
  tipo text NOT NULL DEFAULT 'comprovante' CHECK (tipo IN ('comprovante', 'nota_fiscal', 'boleto', 'outro')),
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 255),
  caminho text NOT NULL UNIQUE,
  tamanho_bytes bigint NOT NULL CHECK (tamanho_bytes BETWEEN 1 AND 10485760),
  mime text NOT NULL CHECK (mime IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  criado_por uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lancamento_anexos_caminho CHECK (caminho LIKE empresa_id::text || '/' || lancamento_id::text || '/%')
);
CREATE INDEX lancamento_anexos_lancamento ON public.lancamento_anexos (lancamento_id);
CREATE INDEX lancamento_anexos_grupo ON public.lancamento_anexos (grupo_parcela) WHERE grupo_parcela IS NOT NULL;
CREATE INDEX lancamento_anexos_empresa ON public.lancamento_anexos (empresa_id);
CREATE INDEX lancamento_anexos_criado_por ON public.lancamento_anexos (criado_por);

-- O lançamento (e o grupo) é da empresa de quem anexa. INVOKER: a RLS de receitas e despesas decide.
CREATE FUNCTION public.lancamento_aceita_anexo(p_tipo text, p_lancamento uuid, p_grupo uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE p_tipo
    WHEN 'receita' THEN EXISTS (SELECT 1 FROM receitas r WHERE r.id = p_lancamento AND r.empresa_id = get_user_empresa_id()
      AND r.deleted_at IS NULL AND (p_grupo IS NULL OR r.grupo_parcela = p_grupo))
    WHEN 'despesa' THEN EXISTS (SELECT 1 FROM despesas d WHERE d.id = p_lancamento AND d.empresa_id = get_user_empresa_id()
      AND d.deleted_at IS NULL AND (p_grupo IS NULL OR d.grupo_parcela = p_grupo))
    ELSE false END;
$$;
REVOKE ALL ON FUNCTION public.lancamento_aceita_anexo(text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lancamento_aceita_anexo(text, uuid, uuid) TO authenticated, service_role;

ALTER TABLE public.lancamento_anexos ENABLE ROW LEVEL SECURITY;
CREATE POLICY lancamento_anexos_select ON public.lancamento_anexos FOR SELECT TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro())
    AND NOT (SELECT seguranca.eh_app_externo()));
CREATE POLICY lancamento_anexos_insert ON public.lancamento_anexos FOR INSERT TO authenticated
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro())
    AND NOT (SELECT seguranca.eh_app_externo())
    AND public.lancamento_aceita_anexo(tipo_lancamento, lancamento_id, grupo_parcela));
CREATE POLICY lancamento_anexos_delete ON public.lancamento_anexos FOR DELETE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro())
    AND NOT (SELECT seguranca.eh_app_externo()));
CREATE POLICY lancamento_anexos_update ON public.lancamento_anexos FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()) AND (SELECT public.can_view_financeiro())
    AND NOT (SELECT seguranca.eh_app_externo()))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id())
    AND public.lancamento_aceita_anexo(tipo_lancamento, lancamento_id, grupo_parcela));
REVOKE ALL ON public.lancamento_anexos FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.lancamento_anexos TO authenticated;
GRANT INSERT (id, tipo_lancamento, lancamento_id, grupo_parcela, tipo, nome, caminho, tamanho_bytes, mime)
  ON public.lancamento_anexos TO authenticated;
GRANT UPDATE (tipo, grupo_parcela) ON public.lancamento_anexos TO authenticated;
GRANT ALL ON public.lancamento_anexos TO service_role;

CREATE TRIGGER trg_enforce_empresa_nao_leitura BEFORE INSERT OR UPDATE OR DELETE ON public.lancamento_anexos
  FOR EACH ROW EXECUTE FUNCTION public.enforce_empresa_nao_leitura();

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('lancamento-anexos', 'lancamento-anexos', false, 10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Caminho: empresa/lançamento/arquivo.ext. Comparado como texto, para caminho malformado não virar erro de cast.
CREATE FUNCTION public.pode_acessar_lancamento_anexo(p_path text, p_escrita boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND NOT seguranca.eh_app_externo() AND public.can_view_financeiro()
    AND split_part(p_path, '/', 1) = public.get_user_empresa_id()::text
    AND p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$'
    AND (NOT p_escrita OR EXISTS (SELECT 1 FROM public.empresas e WHERE e.id = public.get_user_empresa_id()
      AND e.leitura_desde IS NULL AND NOT public.empresa_assinatura_suspensa(e.id)));
$$;
REVOKE ALL ON FUNCTION public.pode_acessar_lancamento_anexo(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pode_acessar_lancamento_anexo(text, boolean) TO authenticated;
CREATE POLICY lancamento_anexo_storage_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'lancamento-anexos' AND public.pode_acessar_lancamento_anexo(name));
CREATE POLICY lancamento_anexo_storage_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'lancamento-anexos' AND public.pode_acessar_lancamento_anexo(name, true));
CREATE POLICY lancamento_anexo_storage_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'lancamento-anexos' AND public.pode_acessar_lancamento_anexo(name, true)
    AND NOT EXISTS (SELECT 1 FROM public.lancamento_anexos a WHERE a.caminho = name));

-- Clipe da lista: quais dos lançamentos (ou grupos) na tela têm anexo. INVOKER: a RLS decide.
CREATE FUNCTION public.get_lancamentos_com_anexo(p_lancamentos uuid[], p_grupos uuid[])
RETURNS SETOF uuid LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT a.lancamento_id FROM lancamento_anexos a WHERE a.lancamento_id = ANY(p_lancamentos)
  UNION
  SELECT a.grupo_parcela FROM lancamento_anexos a WHERE a.grupo_parcela = ANY(p_grupos);
$$;
REVOKE ALL ON FUNCTION public.get_lancamentos_com_anexo(uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_lancamentos_com_anexo(uuid[], uuid[]) TO authenticated, service_role;

-- Lista e totais: filtro "sem comprovante", busca por valor e por nota, e a mesma busca nos dois
-- (a lista procurava pelo nome do projeto e os totais pelo código, que saiu da busca). Compra no cartão não entra em atrasados.
DROP FUNCTION public.get_lancamentos_pagina(text,text,text,text,uuid[],uuid[],uuid[],uuid[],text[],numeric,numeric,text,text,text,integer,integer);
CREATE FUNCTION public.get_lancamentos_pagina(p_from text DEFAULT NULL::text, p_to text DEFAULT NULL::text, p_tipo text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_categorias uuid[] DEFAULT NULL::uuid[], p_projetos uuid[] DEFAULT NULL::uuid[], p_clientes uuid[] DEFAULT NULL::uuid[], p_fornecedores uuid[] DEFAULT NULL::uuid[], p_formas text[] DEFAULT NULL::text[], p_valor_min numeric DEFAULT NULL::numeric, p_valor_max numeric DEFAULT NULL::numeric, p_search text DEFAULT NULL::text, p_sort_key text DEFAULT 'data'::text, p_sort_dir text DEFAULT 'desc'::text, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0, p_anexo text DEFAULT NULL::text)
 RETURNS SETOF lancamentos
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_pagos constant text[] := ARRAY['Recebido','Recebida','Pago','Concluída'];
  v_asc boolean := lower(p_sort_dir) = 'asc';
BEGIN
  RETURN QUERY
  SELECT l.*
  FROM public.lancamentos l
  WHERE l.deleted_at IS NULL
    AND l.status <> 'Cancelado'
    AND l.is_fatura_payment = false
    AND (p_from IS NULL OR l.data_vencimento >= p_from::date)
    AND (p_to   IS NULL OR l.data_vencimento <= p_to::date)
    AND (p_tipo IS NULL OR l.tipo = p_tipo)
    AND (p_categorias  IS NULL OR array_length(p_categorias,1)  IS NULL OR l.categoria_id  = ANY(p_categorias))
    AND (p_projetos    IS NULL OR array_length(p_projetos,1)    IS NULL OR l.projeto_id    = ANY(p_projetos))
    AND (p_clientes    IS NULL OR array_length(p_clientes,1)    IS NULL OR (l.tipo = 'receita' AND l.contraparte_id = ANY(p_clientes)))
    AND (p_fornecedores IS NULL OR array_length(p_fornecedores,1) IS NULL OR (l.tipo = 'despesa' AND l.contraparte_id = ANY(p_fornecedores)))
    AND (p_formas IS NULL OR array_length(p_formas,1) IS NULL OR l.forma_pagamento = ANY(p_formas))
    AND (p_valor_min IS NULL OR l.valor >= p_valor_min)
    AND (p_valor_max IS NULL OR l.valor <= p_valor_max)
    AND (
      p_search IS NULL OR p_search = '' OR
      l.descricao ILIKE '%'||p_search||'%' OR
      COALESCE(l.contraparte_nome,'') ILIKE '%'||p_search||'%' OR
      COALESCE(l.categoria_nome,'')   ILIKE '%'||p_search||'%' OR
      COALESCE(l.projeto_nome,'')     ILIKE '%'||p_search||'%' OR
      COALESCE(l.nota_fiscal,'')      ILIKE '%'||p_search||'%' OR
      (p_search ~ '^[0-9][0-9.]*(,[0-9]{0,2})?$'
        AND replace(l.valor::numeric(14,2)::text, '.', ',') LIKE replace(p_search, '.', '')||'%')
    )
    AND (
      p_status IS NULL
      OR (p_status = 'pagos'      AND l.status = ANY(v_pagos))
      OR (p_status = 'pendentes'  AND NOT (l.status = ANY(v_pagos)))
      OR (p_status = 'atrasados'  AND NOT (l.status = ANY(v_pagos)) AND l.fatura_id IS NULL AND l.data_vencimento < v_hoje)
    )
    AND (p_anexo IS NULL OR (l.tipo <> 'transferencia' AND (p_anexo = 'com') = EXISTS (
      SELECT 1 FROM public.lancamento_anexos a
      WHERE a.lancamento_id = l.id OR (l.grupo_parcela IS NOT NULL AND a.grupo_parcela = l.grupo_parcela))))
  ORDER BY
    CASE WHEN p_sort_key = 'data'  AND NOT v_asc THEN COALESCE(l.data_efetivacao, l.data_vencimento) END DESC NULLS LAST,
    CASE WHEN p_sort_key = 'data'  AND v_asc     THEN COALESCE(l.data_efetivacao, l.data_vencimento) END ASC  NULLS LAST,
    CASE WHEN p_sort_key = 'valor' AND NOT v_asc THEN l.valor END DESC NULLS LAST,
    CASE WHEN p_sort_key = 'valor' AND v_asc     THEN l.valor END ASC  NULLS LAST,
    CASE WHEN p_sort_key IN ('descricao','categoria','projeto','contraparte','status') AND NOT v_asc
      THEN lower(COALESCE(
        CASE p_sort_key WHEN 'descricao' THEN l.descricao WHEN 'categoria' THEN l.categoria_nome
          WHEN 'projeto' THEN l.projeto_nome WHEN 'contraparte' THEN l.contraparte_nome
          WHEN 'status' THEN l.status END, '')) END DESC NULLS LAST,
    CASE WHEN p_sort_key IN ('descricao','categoria','projeto','contraparte','status') AND v_asc
      THEN lower(COALESCE(
        CASE p_sort_key WHEN 'descricao' THEN l.descricao WHEN 'categoria' THEN l.categoria_nome
          WHEN 'projeto' THEN l.projeto_nome WHEN 'contraparte' THEN l.contraparte_nome
          WHEN 'status' THEN l.status END, '')) END ASC NULLS LAST,
    l.data_vencimento DESC, l.id DESC
  LIMIT p_limit OFFSET p_offset;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_lancamentos_pagina(text,text,text,text,uuid[],uuid[],uuid[],uuid[],text[],numeric,numeric,text,text,text,integer,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_lancamentos_pagina(text,text,text,text,uuid[],uuid[],uuid[],uuid[],text[],numeric,numeric,text,text,text,integer,integer,text) TO authenticated, service_role;

DROP FUNCTION public.get_lancamentos_resumo(text,text,text,text,uuid[],uuid[],uuid[],uuid[],text[],numeric,numeric,text);
CREATE FUNCTION public.get_lancamentos_resumo(p_from text DEFAULT NULL::text, p_to text DEFAULT NULL::text, p_tipo text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_categorias uuid[] DEFAULT NULL::uuid[], p_projetos uuid[] DEFAULT NULL::uuid[], p_clientes uuid[] DEFAULT NULL::uuid[], p_fornecedores uuid[] DEFAULT NULL::uuid[], p_formas text[] DEFAULT NULL::text[], p_valor_min numeric DEFAULT NULL::numeric, p_valor_max numeric DEFAULT NULL::numeric, p_search text DEFAULT NULL::text, p_anexo text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v json;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_pagos constant text[] := ARRAY['Recebido','Recebida','Pago','Concluída'];
BEGIN
  WITH base AS (
    SELECT l.*
    FROM public.lancamentos l
    WHERE l.deleted_at IS NULL
      AND l.status <> 'Cancelado'
      AND l.is_fatura_payment = false
      AND (p_from IS NULL OR l.data_vencimento >= p_from::date)
      AND (p_to   IS NULL OR l.data_vencimento <= p_to::date)
      AND (p_tipo IS NULL OR l.tipo = p_tipo)
      AND (p_categorias  IS NULL OR array_length(p_categorias,1)  IS NULL OR l.categoria_id  = ANY(p_categorias))
      AND (p_projetos    IS NULL OR array_length(p_projetos,1)    IS NULL OR l.projeto_id    = ANY(p_projetos))
      AND (p_clientes    IS NULL OR array_length(p_clientes,1)    IS NULL OR (l.tipo = 'receita' AND l.contraparte_id = ANY(p_clientes)))
      AND (p_fornecedores IS NULL OR array_length(p_fornecedores,1) IS NULL OR (l.tipo = 'despesa' AND l.contraparte_id = ANY(p_fornecedores)))
      AND (p_formas IS NULL OR array_length(p_formas,1) IS NULL OR l.forma_pagamento = ANY(p_formas))
      AND (p_valor_min IS NULL OR l.valor >= p_valor_min)
      AND (p_valor_max IS NULL OR l.valor <= p_valor_max)
      AND (
        p_search IS NULL OR p_search = '' OR
        l.descricao ILIKE '%'||p_search||'%' OR
        COALESCE(l.contraparte_nome,'') ILIKE '%'||p_search||'%' OR
        COALESCE(l.categoria_nome,'')   ILIKE '%'||p_search||'%' OR
        COALESCE(l.projeto_nome,'')     ILIKE '%'||p_search||'%' OR
      COALESCE(l.nota_fiscal,'')      ILIKE '%'||p_search||'%' OR
      (p_search ~ '^[0-9][0-9.]*(,[0-9]{0,2})?$'
        AND replace(l.valor::numeric(14,2)::text, '.', ',') LIKE replace(p_search, '.', '')||'%')
      )
      AND (
        p_status IS NULL
        OR (p_status = 'pagos'      AND l.status = ANY(v_pagos))
        OR (p_status = 'pendentes'  AND NOT (l.status = ANY(v_pagos)))
        OR (p_status = 'atrasados'  AND NOT (l.status = ANY(v_pagos)) AND l.fatura_id IS NULL AND l.data_vencimento < v_hoje)
      )
    AND (p_anexo IS NULL OR (l.tipo <> 'transferencia' AND (p_anexo = 'com') = EXISTS (
      SELECT 1 FROM public.lancamento_anexos a
      WHERE a.lancamento_id = l.id OR (l.grupo_parcela IS NOT NULL AND a.grupo_parcela = l.grupo_parcela))))
  )
  SELECT json_build_object(
    'total_count', COUNT(*),
    'recebido',  COALESCE(SUM(valor) FILTER (WHERE tipo='receita' AND status = ANY(v_pagos)), 0),
    'a_receber', COALESCE(SUM(valor) FILTER (WHERE tipo='receita' AND NOT (status = ANY(v_pagos))), 0),
    'pago',      COALESCE(SUM(valor) FILTER (WHERE tipo='despesa' AND status = ANY(v_pagos)), 0),
    'a_pagar',   COALESCE(SUM(valor) FILTER (WHERE tipo='despesa' AND NOT (status = ANY(v_pagos))), 0),
    'receitas',  COALESCE(SUM(valor) FILTER (WHERE tipo='receita'), 0),
    'despesas',  COALESCE(SUM(valor) FILTER (WHERE tipo='despesa'), 0),
    'atrasados_count', COUNT(*) FILTER (WHERE NOT (status = ANY(v_pagos)) AND fatura_id IS NULL AND data_vencimento < v_hoje AND tipo <> 'transferencia'),
    'atrasados_pagar', COUNT(*) FILTER (WHERE tipo='despesa' AND NOT (status = ANY(v_pagos)) AND fatura_id IS NULL AND data_vencimento < v_hoje),
    'atrasados_receber', COUNT(*) FILTER (WHERE tipo='receita' AND NOT (status = ANY(v_pagos)) AND fatura_id IS NULL AND data_vencimento < v_hoje)
  ) INTO v
  FROM base;

  RETURN v;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_lancamentos_resumo(text,text,text,text,uuid[],uuid[],uuid[],uuid[],text[],numeric,numeric,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_lancamentos_resumo(text,text,text,text,uuid[],uuid[],uuid[],uuid[],text[],numeric,numeric,text,text) TO authenticated, service_role;

