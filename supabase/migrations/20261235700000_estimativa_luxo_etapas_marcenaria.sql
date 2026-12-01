-- Estimativa de obra (SPEC 136/137): padrão luxo, etapas que faltavam e marcenaria por m².
--
-- Feedback de 01/12 (engenheiro que conferiu uma estimativa de alto padrão):
--   1. Faltavam etapas na lista (impermeabilização, forro e gesso, vidros, bancadas, iluminação, projetos e taxas).
--      Os percentuais foram redistribuídos para continuar somando 100; "limpeza e entrega" caiu de 7% para 2%
--      (já era apontada como alta em docs/operations/VALIDACAO_ESTIMATIVA_OBRA_2026-10-20.md).
--   2. A marcenaria valia 6% ou 11% do CUB, algo como R$ 370/m² na completa do alto padrão. Passa a ser valor por
--      m² construído, com o padrão alto como referência e um fator por padrão. É referência da Pilar (sem fonte
--      pública): entra como "referência provisória" e alarga a faixa até a empresa informar o valor dela.
--   3. Padrão luxo: não existe CUB de luxo. A base é o CUB alto vezes 1,9, também referência a calibrar.
--
-- Os valores novos são estimativa da Pilar, não dado medido: o parâmetro continua "em validação".

UPDATE public.estimativa_parametros p
SET parametros =
      jsonb_set(
        p.parametros || (v.novo - 'adicionais'),
        '{adicionais}',
        (p.parametros -> 'adicionais') || (v.novo -> 'adicionais')
      )
FROM (SELECT $json$
{
  "produtividade_h_m2": { "baixo": 28, "normal": 34, "alto": 42, "luxo": 52, "industrial": 18 },
  "fator_sobre_alto": { "luxo": 1.9 },
  "etapas": [
    { "id": "preliminares", "nome": "Serviços preliminares", "fase": "prel", "percentual": 3 },
    { "id": "projetos", "nome": "Projetos, taxas e ART", "fase": "prel", "percentual": 3 },
    { "id": "estrutura", "nome": "Estrutura", "fase": "estr", "percentual": 16 },
    { "id": "alvenaria", "nome": "Alvenaria", "fase": "alv", "percentual": 7 },
    { "id": "cobertura", "nome": "Cobertura", "fase": "alv", "percentual": 6 },
    { "id": "impermeabilizacao", "nome": "Impermeabilização", "fase": "alv", "percentual": 2 },
    { "id": "instalacoes", "nome": "Instalações elétricas e hidráulicas", "fase": "inst", "percentual": 14 },
    { "id": "forro", "nome": "Forro e gesso", "fase": "rev", "percentual": 3 },
    { "id": "revestimentos", "nome": "Revestimentos", "fase": "rev", "percentual": 13 },
    { "id": "pisos", "nome": "Pisos", "fase": "rev", "percentual": 7 },
    { "id": "esquadrias", "nome": "Esquadrias", "fase": "acab", "percentual": 8 },
    { "id": "vidros", "nome": "Vidros e espelhos", "fase": "acab", "percentual": 2 },
    { "id": "bancadas", "nome": "Bancadas e pedras", "fase": "acab", "percentual": 3 },
    { "id": "iluminacao", "nome": "Iluminação e luminárias", "fase": "acab", "percentual": 2 },
    { "id": "pintura", "nome": "Pintura", "fase": "acab", "percentual": 5 },
    { "id": "loucas", "nome": "Louças e metais", "fase": "acab", "percentual": 4 },
    { "id": "limpeza", "nome": "Limpeza e entrega", "fase": "ent", "percentual": 2 }
  ],
  "fases": [
    { "id": "prel", "nome": "Serviços preliminares", "inicio": 0, "fim": 0.07, "etapas": [
      { "nome": "Projetos, taxas e ART", "servicos": ["Projetos executivos", "Taxas e licenças", "ART"] },
      { "nome": "Canteiro", "servicos": ["Ligações provisórias", "Tapume e barracão"] },
      { "nome": "Locação", "servicos": ["Locação da obra"] } ] },
    { "id": "fund", "nome": "Fundação", "inicio": 0.05, "fim": 0.16, "etapas": [
      { "nome": "Fundação", "servicos": ["Escavação", "Estacas e blocos", "Vigas baldrame"] },
      { "nome": "Impermeabilização", "servicos": ["Baldrame"] } ] },
    { "id": "estr", "nome": "Estrutura", "inicio": 0.14, "fim": 0.38, "etapas": [
      { "nome": "Pilares e vigas", "servicos": ["Formas", "Armação", "Concretagem"] },
      { "nome": "Lajes", "servicos": ["Laje do térreo", "Laje do pavimento superior"] } ] },
    { "id": "alv", "nome": "Alvenaria e cobertura", "inicio": 0.32, "fim": 0.52, "etapas": [
      { "nome": "Alvenaria", "servicos": ["Vedação", "Vergas e contravergas"] },
      { "nome": "Cobertura", "servicos": ["Estrutura do telhado", "Telhamento", "Calhas e rufos"] },
      { "nome": "Impermeabilização de lajes e áreas molhadas", "servicos": ["Lajes e coberturas", "Banheiros e áreas molhadas"] } ] },
    { "id": "inst", "nome": "Instalações", "inicio": 0.45, "fim": 0.70, "etapas": [
      { "nome": "Elétrica", "servicos": ["Infraestrutura", "Fiação", "Quadros"] },
      { "nome": "Hidrossanitária", "servicos": ["Água fria e quente", "Esgoto", "Águas pluviais"] } ] },
    { "id": "rev", "nome": "Revestimentos e pisos", "inicio": 0.60, "fim": 0.80, "etapas": [
      { "nome": "Revestimentos", "servicos": ["Chapisco e reboco", "Cerâmica de parede"] },
      { "nome": "Forro e gesso", "servicos": ["Forro de gesso", "Sancas e molduras"] },
      { "nome": "Pisos", "servicos": ["Contrapiso", "Porcelanato"] } ] },
    { "id": "acab", "nome": "Esquadrias e acabamentos", "inicio": 0.75, "fim": 0.97, "etapas": [
      { "nome": "Esquadrias", "servicos": ["Portas", "Janelas"] },
      { "nome": "Vidros e espelhos", "servicos": ["Vidros", "Espelhos e guarda-corpos"] },
      { "nome": "Bancadas e pedras", "servicos": ["Bancadas", "Soleiras e peitoris"] },
      { "nome": "Acabamentos", "servicos": ["Pintura", "Louças e metais"] },
      { "nome": "Iluminação e luminárias", "servicos": ["Luminárias", "Pontos de iluminação"] } ] },
    { "id": "adic", "nome": "Adicionais", "inicio": 0.66, "fim": 0.97, "etapas": [] },
    { "id": "ent", "nome": "Limpeza e entrega", "inicio": 0.96, "fim": 1, "etapas": [
      { "nome": "Entrega", "servicos": ["Limpeza final", "Vistoria com o cliente", "Entrega das chaves"] } ] }
  ],
  "adicionais": {
    "gourmet": { "rotulo": "Área gourmet", "tipo": "por_padrao", "valores": { "baixo": 25000, "normal": 45000, "alto": 80000, "luxo": 150000 }, "nota": "pelo padrão da obra", "fase": "adic", "servicos": ["Execução"] },
    "marcenaria": { "rotulo": "Marcenaria", "tipo": "por_m2_obra_por_nivel", "valores": { "basica": 600, "completa": 1400 }, "fator_padrao": { "baixo": 0.25, "normal": 0.5, "alto": 1, "luxo": 1.8 }, "nota": "por m² construído, com o padrão alto como referência", "fase": "adic", "servicos": ["Medição", "Produção", "Instalação"] }
  }
}
$json$::jsonb AS novo) v
WHERE p.id = 'default';

-- A marcenaria mudou de unidade (de % da base para R$ por m²): um ajuste antigo da empresa seria lido como R$ por m².
UPDATE public.estimativa_ajustes_empresa
SET adicionais = adicionais - 'marcenaria'
WHERE adicionais ? 'marcenaria';
