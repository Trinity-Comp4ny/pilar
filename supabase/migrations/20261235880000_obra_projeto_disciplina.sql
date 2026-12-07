-- SPEC 174: a disciplina é escolhida no envio. A pasta do projeto se perde no upload, e sem ela o leitor
-- não reconhecia mais da metade dos arquivos de uma obra testada.
ALTER TABLE public.obra_projeto_arquivo
  ADD COLUMN disciplina text
  CHECK (disciplina IN ('arquitetura', 'estrutura', 'metálica', 'elétrica', 'hidráulica', 'outros'));

GRANT INSERT (disciplina) ON public.obra_projeto_arquivo TO authenticated;
