-- SPEC 174 (fase 1): arquivos de projeto (DWG/IFC) da obra e o status de leitura de cada um.
-- O status só o servidor de leitura muda (service_role); o usuário envia e remove.

CREATE TABLE public.obra_projeto_arquivo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (length(nome) BETWEEN 1 AND 255),
  caminho text NOT NULL UNIQUE,
  tamanho_bytes bigint NOT NULL CHECK (tamanho_bytes > 0),
  formato text NOT NULL CHECK (formato IN ('dwg', 'ifc')),
  status text NOT NULL DEFAULT 'na_fila' CHECK (status IN ('na_fila', 'lendo', 'pronto', 'revisar', 'falhou')),
  detalhe text,
  criado_por uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- o arquivo mora na pasta da própria empresa e obra
  CONSTRAINT obra_projeto_arquivo_caminho CHECK (caminho LIKE empresa_id::text || '/' || obra_id::text || '/%')
);

CREATE INDEX obra_projeto_arquivo_obra ON public.obra_projeto_arquivo (obra_id, created_at DESC);
CREATE INDEX obra_projeto_arquivo_empresa ON public.obra_projeto_arquivo (empresa_id);

CREATE INDEX obra_projeto_arquivo_criado_por ON public.obra_projeto_arquivo (criado_por);

ALTER TABLE public.obra_projeto_arquivo ENABLE ROW LEVEL SECURITY;

CREATE POLICY obra_projeto_arquivo_select ON public.obra_projeto_arquivo
  FOR SELECT TO authenticated USING (empresa_id = (SELECT public.get_user_empresa_id()));

CREATE POLICY obra_projeto_arquivo_insert ON public.obra_projeto_arquivo
  FOR INSERT TO authenticated WITH CHECK (
    empresa_id = (SELECT public.get_user_empresa_id())
    AND EXISTS (SELECT 1 FROM public.obras o WHERE o.id = obra_id AND o.empresa_id = (SELECT public.get_user_empresa_id()))
  );

CREATE POLICY obra_projeto_arquivo_delete ON public.obra_projeto_arquivo
  FOR DELETE TO authenticated USING (empresa_id = (SELECT public.get_user_empresa_id()));

REVOKE ALL ON public.obra_projeto_arquivo FROM public, anon, authenticated;
GRANT SELECT, DELETE ON public.obra_projeto_arquivo TO authenticated;
GRANT INSERT (obra_id, nome, caminho, tamanho_bytes, formato) ON public.obra_projeto_arquivo TO authenticated;
GRANT ALL ON public.obra_projeto_arquivo TO service_role;

-- Bucket privado. 200 MB: há DWG/IFC de até 127 MB nas obras testadas.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('obra-projeto', 'obra-projeto', false, 209715200)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit;

CREATE POLICY obra_projeto_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'obra-projeto' AND (storage.foldername(name))[1] = public.get_user_empresa_id_text());

CREATE POLICY obra_projeto_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'obra-projeto' AND (storage.foldername(name))[1] = public.get_user_empresa_id_text());

CREATE POLICY obra_projeto_storage_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'obra-projeto' AND (storage.foldername(name))[1] = public.get_user_empresa_id_text());
