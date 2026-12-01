-- Preço de composição do SINAPI (serviço pronto: material, mão de obra e encargos) na mesma tabela dos insumos.
-- Os códigos de composição e de insumo não se repetem (conferido no arquivo de out/2026: 5.038 insumos, 10.710
-- composições, nenhum código em comum). Origem nova: CC = custo de composição.
ALTER TABLE public.sinapi_precos_insumo DROP CONSTRAINT IF EXISTS sinapi_precos_insumo_origem_check;
ALTER TABLE public.sinapi_precos_insumo
  ADD CONSTRAINT sinapi_precos_insumo_origem_check CHECK (origem IN ('C', 'CR', 'CC'));
