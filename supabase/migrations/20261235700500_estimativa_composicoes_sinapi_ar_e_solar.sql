-- Estimativa de obra (SPEC 137): ar-condicionado e aquecedor solar passam a usar o custo de COMPOSIÇÃO do SINAPI
-- (serviço pronto, fornecimento e instalação, material + mão de obra + encargos) em vez do aparelho avulso.
--
--   ar-condicionado split inverter hi-wall (parede), ciclo frio: 9.000 (103244), 12.000 (103247), 18.000 (103250)
--   e 24.000 BTU/h (103253). O de 36.000 BTU/h (107232) ainda não tem custo em nenhuma UF: fica a definir e passa a
--   valer sozinho quando a Caixa publicar.
--   aquecedor solar: reservatório inox de 1.000 L com 5 placas coletoras, fornecimento e instalação (103523).
--
-- Conferido na planilha SINAPI_Referência de out/2026 (abas CSD e CCD, preço nas 27 UFs, exceto o 107232).

UPDATE public.estimativa_parametros p
SET parametros = jsonb_set(
      p.parametros,
      '{adicionais}',
      (p.parametros -> 'adicionais') || v.novo
    )
FROM (SELECT $json$
{
  "ac9": { "rotulo": "Ar-condicionado split 9.000 BTU", "tipo": "a_definir", "categoria": "climatizacao", "unidade": "un", "sinapi": { "codigo": 103244 }, "nota": "composição SINAPI: split inverter hi-wall, ciclo frio, fornecimento e instalação", "fase": "inst", "servicos": ["Fornecimento e instalação do aparelho"] },
  "ac12": { "rotulo": "Ar-condicionado split 12.000 BTU", "tipo": "a_definir", "categoria": "climatizacao", "unidade": "un", "sinapi": { "codigo": 103247 }, "nota": "composição SINAPI: split inverter hi-wall, ciclo frio, fornecimento e instalação", "fase": "inst", "servicos": ["Fornecimento e instalação do aparelho"] },
  "ac18": { "rotulo": "Ar-condicionado split 18.000 BTU", "tipo": "a_definir", "categoria": "climatizacao", "unidade": "un", "sinapi": { "codigo": 103250 }, "nota": "composição SINAPI: split inverter hi-wall, ciclo frio, fornecimento e instalação", "fase": "inst", "servicos": ["Fornecimento e instalação do aparelho"] },
  "ac24": { "rotulo": "Ar-condicionado split 24.000 BTU", "tipo": "a_definir", "categoria": "climatizacao", "unidade": "un", "sinapi": { "codigo": 103253 }, "nota": "composição SINAPI: split inverter hi-wall, ciclo frio, fornecimento e instalação", "fase": "inst", "servicos": ["Fornecimento e instalação do aparelho"] },
  "ac36": { "rotulo": "Ar-condicionado split 36.000 BTU", "tipo": "a_definir", "categoria": "climatizacao", "unidade": "un", "sinapi": { "codigo": 107232 }, "nota": "composição SINAPI: split inverter hi-wall, ciclo quente/frio; sem custo publicado ainda, informe o valor", "fase": "inst", "servicos": ["Fornecimento e instalação do aparelho"] },
  "acinst": { "rotulo": "Instalação dos aparelhos de ar-condicionado", "tipo": "a_definir", "categoria": "climatizacao", "unidade": "ponto", "nota": "infraestrutura frigorífica e dreno por ponto, se não estiver na composição do aparelho; sem preço público, informe o valor", "fase": "inst", "servicos": ["Infraestrutura frigorífica", "Dreno"] },
  "aqsolar": { "rotulo": "Aquecedor solar", "tipo": "a_definir", "categoria": "energia", "unidade": "conjunto", "sinapi": { "codigo": 103523 }, "nota": "composição SINAPI: reservatório inox de 1.000 L com 5 placas coletoras, fornecimento e instalação", "fase": "inst", "servicos": ["Fornecimento e instalação do conjunto"] }
}
$json$::jsonb AS novo) v
WHERE p.id = 'default';
