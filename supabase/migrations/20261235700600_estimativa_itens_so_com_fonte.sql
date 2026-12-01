-- Estimativa de obra (SPEC 137): fundação, piscina, paisagismo e marcenaria só com preço de fonte.
--
-- Antes, os quatro eram montados com quantidades e acréscimos de mão de obra deduzidos pela Pilar (ex.: 90% sobre
-- os insumos da fundação) e com valor de reserva quando faltava preço. Agora cada um é "a definir" por unidade, e
-- o preço vem, nesta ordem, do usuário, da empresa e do SINAPI:
--   paisagismo: composição 98504, plantio de grama batatais em placas (R$/m²), sobre a área livre do terreno.
--               Árvores, canteiros e projeto paisagístico ficam por conta da empresa.
--   fundação:   sem composição por m² no SINAPI (a Caixa publica estaca, sapata e radier por serviço: m, m³, kg).
--               O valor por m² de projeção é da empresa, a partir do projeto de fundação.
--   piscina:    o SINAPI só tem o revestimento (pastilha), não a piscina pronta. Valor por m² da empresa.
--   marcenaria: o SINAPI só traz insumos (MDF, ferragem, hora de marceneiro). Valor do conjunto da empresa.

UPDATE public.estimativa_parametros p
SET parametros = jsonb_set(
      p.parametros,
      '{adicionais}',
      (p.parametros -> 'adicionais') || v.novo
    )
FROM (SELECT $json$
{
  "fundacao": { "rotulo": "Fundação", "tipo": "a_definir", "unidade": "m²", "nota": "por m² de projeção; o CUB não inclui fundação. O SINAPI tem estaca, sapata e radier por serviço: informe o valor do projeto", "fase": "fund", "servicos": ["Estacas ou sapatas", "Blocos e baldrames", "Impermeabilização"] },
  "piscina": { "rotulo": "Piscina", "tipo": "a_definir", "unidade": "m²", "nota": "por m² de piscina, com casa de máquinas, filtro, bomba e iluminação; o SINAPI só tem o revestimento", "fase": "adic", "servicos": ["Escavação e estrutura", "Revestimento e equipamentos"] },
  "paisagismo": { "rotulo": "Paisagismo", "tipo": "a_definir", "unidade": "m²", "sinapi": { "codigo": 98504 }, "nota": "composição SINAPI: plantio de grama batatais em placas, sobre a área livre; árvores, canteiros e projeto à parte", "fase": "adic", "servicos": ["Preparo do solo", "Plantio"] },
  "marcenaria": { "rotulo": "Marcenaria", "tipo": "a_definir", "unidade": "conjunto", "nota": "móveis planejados por ambiente; o SINAPI só tem insumos, sem o móvel pronto", "fase": "adic", "servicos": ["Medição", "Produção", "Instalação"] }
}
$json$::jsonb AS novo) v
WHERE p.id = 'default';

-- Ajustes antigos da empresa nesses itens eram sobre acréscimos e valores de reserva que não existem mais.
UPDATE public.estimativa_ajustes_empresa
SET adicionais = adicionais - 'fundacao' - 'piscina' - 'paisagismo' - 'marcenaria'
WHERE adicionais ?| array['fundacao','piscina','paisagismo','marcenaria'];
