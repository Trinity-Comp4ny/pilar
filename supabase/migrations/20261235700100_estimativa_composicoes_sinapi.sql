-- Estimativa de obra (SPEC 136/137): fundação, piscina, paisagismo e área gourmet por escopo, com insumos do SINAPI.
--
-- Antes: fundação 6% da base, piscina R$ 2.500/m², paisagismo R$ 110/m² e gourmet um valor fechado por padrão, tudo
-- referência provisória da Pilar. Agora cada um é uma composição: quantidades de insumos (da Pilar) vezes o preço
-- do SINAPI na UF e no regime da obra, mais um acréscimo de mão de obra e perdas. O que não tem preço público
-- (churrasqueira, bomba e filtro da piscina) entra como valor fixo da Pilar por padrão. Sem o preço de algum insumo
-- na UF, vale a `referencia_por_base` e a origem fica "provisória".
--
-- Insumos (códigos do SINAPI, conferidos na planilha de 10/2026): concreto usinado C25 (1527), aço CA-50 10 mm (34),
-- compensado resinado para forma (1355), estaca pré-moldada de 50 t (38539), pastilha de piscina (36881), argamassa
-- polimérica impermeabilizante (135), grama em placas (3322), terra vegetal (7253), mudas (365, 359, 360), bancada
-- de granito (38364) e cuba de aço inox (1744).
-- As quantidades por m² e os acréscimos são estimativa da Pilar a calibrar com obras reais: o parâmetro continua
-- "em validação".

UPDATE public.estimativa_parametros p
SET parametros =
      jsonb_set(
        p.parametros,
        '{adicionais}',
        (p.parametros -> 'adicionais') || (v.novo -> 'adicionais')
      )
FROM (SELECT $json$
{
  "adicionais": {
    "fundacao": {
      "rotulo": "Fundação", "tipo": "por_composicao", "base": "projecao_m2", "acrescimo_pct": 90, "referencia_por_base": 400,
      "insumos": [
        { "codigo": 1527, "rotulo": "Concreto usinado C25", "unidade": "m³", "qtd": 0.22 },
        { "codigo": 34, "rotulo": "Aço CA-50 10 mm", "unidade": "kg", "qtd": 20 },
        { "codigo": 1355, "rotulo": "Compensado resinado para forma", "unidade": "m²", "qtd": 1.2 },
        { "codigo": 38539, "rotulo": "Estaca pré-moldada 50 t", "unidade": "m", "qtd": 0.35 }
      ],
      "nota": "por m² de projeção da obra: concreto, aço, forma e estaca", "fase": "fund", "servicos": []
    },
    "piscina": {
      "rotulo": "Piscina", "tipo": "por_composicao", "base": "quantidade", "acrescimo_pct": 80, "referencia_por_base": 2500,
      "fixo_por_padrao": { "baixo": 12000, "normal": 18000, "alto": 30000, "luxo": 60000 },
      "insumos": [
        { "codigo": 1527, "rotulo": "Concreto usinado C25", "unidade": "m³", "qtd": 0.9 },
        { "codigo": 34, "rotulo": "Aço CA-50 10 mm", "unidade": "kg", "qtd": 72 },
        { "codigo": 1355, "rotulo": "Compensado resinado para forma", "unidade": "m²", "qtd": 2 },
        { "codigo": 36881, "rotulo": "Pastilha para piscina", "unidade": "m²", "qtd": 1.7 },
        { "codigo": 135, "rotulo": "Argamassa polimérica impermeabilizante", "unidade": "kg", "qtd": 6 }
      ],
      "nota": "por m² de piscina, mais casa de máquinas, filtro, bomba e iluminação", "fase": "adic",
      "servicos": ["Escavação e estrutura", "Revestimento e equipamentos"]
    },
    "gourmet": {
      "rotulo": "Área gourmet", "tipo": "por_composicao", "base": "unico", "acrescimo_pct": 0, "referencia_por_base": 45000,
      "m2_cub_por_padrao": { "baixo": 8, "normal": 14, "alto": 20, "luxo": 28 },
      "fixo_por_padrao": { "baixo": 6000, "normal": 12000, "alto": 25000, "luxo": 55000 },
      "insumos": [
        { "codigo": 38364, "rotulo": "Bancada de granito", "unidade": "un", "qtd": 1 },
        { "codigo": 1744, "rotulo": "Cuba de aço inox", "unidade": "un", "qtd": 1 }
      ],
      "nota": "construção equivalente ao CUB do padrão, bancada de granito e churrasqueira", "fase": "adic",
      "servicos": ["Execução", "Bancada e churrasqueira"]
    },
    "paisagismo": {
      "rotulo": "Paisagismo", "tipo": "por_composicao", "base": "quantidade", "acrescimo_pct": 60, "referencia_por_base": 110,
      "insumos": [
        { "codigo": 3322, "rotulo": "Grama em placas", "unidade": "m²", "qtd": 0.6 },
        { "codigo": 7253, "rotulo": "Terra vegetal", "unidade": "m³", "qtd": 0.1 },
        { "codigo": 365, "rotulo": "Muda de arbusto", "unidade": "un", "qtd": 0.5 },
        { "codigo": 359, "rotulo": "Muda de árvore ornamental", "unidade": "un", "qtd": 0.01 },
        { "codigo": 360, "rotulo": "Muda de forração", "unidade": "un", "qtd": 3 }
      ],
      "nota": "por m² de área livre do terreno", "fase": "adic", "servicos": ["Preparo do solo", "Plantio"]
    }
  }
}
$json$::jsonb AS novo) v
WHERE p.id = 'default';

-- A unidade e os campos dos quatro itens mudaram: um ajuste antigo da empresa (ex.: R$ por m² da piscina, % da
-- fundação) seria lido com outro significado. Os ajustes de outros itens ficam.
UPDATE public.estimativa_ajustes_empresa
SET adicionais = adicionais - 'fundacao' - 'piscina' - 'gourmet' - 'paisagismo'
WHERE adicionais ?| ARRAY['fundacao', 'piscina', 'gourmet', 'paisagismo'];
