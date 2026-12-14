-- Estimativa de obra (SPEC 137): mapeamento completo da obra. Serviços que toda obra pode ter e que o CUB não cobre.
-- Todos entram como "a definir": sem tabela de fonte (SINAPI, CUB) com preço por unidade, o valor é da empresa ou do
-- usuário. Eles aparecem na lista, no cronograma e no desembolso na fase indicada.

UPDATE public.estimativa_parametros p
SET parametros = jsonb_set(p.parametros,'{adicionais}',(p.parametros -> 'adicionais') || v.novo)
FROM (SELECT $json$
{
 "demolicao": {
  "rotulo": "Demolição e limpeza do terreno",
  "tipo": "a_definir",
  "unidade": "m²",
  "nota": "limpeza e demolição do que existe no lote; informe o valor do orçamento",
  "fase": "prel",
  "servicos": [
   "Demolição",
   "Remoção de entulho",
   "Limpeza do terreno"
  ]
 },
 "sondagem": {
  "rotulo": "Sondagem e levantamento topográfico",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "exigidos antes do projeto de fundação; valor do laudo contratado",
  "fase": "prel",
  "servicos": [
   "Sondagem do solo",
   "Levantamento topográfico"
  ]
 },
 "spda": {
  "rotulo": "SPDA (para-raios) e aterramento",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "sistema de proteção contra descargas atmosféricas; valor do projeto e da instalação",
  "fase": "inst",
  "servicos": [
   "Captores e descidas",
   "Malha de aterramento"
  ]
 },
 "cftv": {
  "rotulo": "CFTV, alarme e interfone",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "segurança e comunicação; valor do fornecedor",
  "fase": "inst",
  "servicos": [
   "Infraestrutura",
   "Câmeras e central",
   "Interfone"
  ]
 },
 "gerador": {
  "rotulo": "Gerador de energia",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "gerador e quadro de transferência; valor do fornecedor",
  "fase": "inst",
  "servicos": [
   "Base e exaustão",
   "Gerador",
   "Quadro de transferência"
  ]
 },
 "gas": {
  "rotulo": "Central de gás",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "rede e central de GLP ou gás natural; valor do projeto e da instalação",
  "fase": "inst",
  "servicos": [
   "Central e abrigo",
   "Rede de distribuição",
   "Teste de estanqueidade"
  ]
 },
 "cisterna": {
  "rotulo": "Cisterna e reaproveitamento de água",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "reservação de água de chuva e reuso; valor do projeto e da instalação",
  "fase": "inst",
  "servicos": [
   "Escavação e reservatório",
   "Filtragem e bombeamento"
  ]
 },
 "pci": {
  "rotulo": "Prevenção e combate a incêndio",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "hidrantes, extintores, sinalização e AVCB; valor do projeto e da instalação",
  "fase": "inst",
  "servicos": [
   "Rede e hidrantes",
   "Extintores e sinalização",
   "Laudo e AVCB"
  ]
 },
 "churrasqueira": {
  "rotulo": "Churrasqueira",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "valor por churrasqueira instalada",
  "fase": "adic",
  "servicos": [
   "Estrutura e coifa",
   "Revestimento"
  ]
 },
 "quadra": {
  "rotulo": "Quadra esportiva",
  "tipo": "a_definir",
  "unidade": "m²",
  "nota": "valor por m² de quadra",
  "fase": "adic",
  "servicos": [
   "Base e contrapiso",
   "Piso e demarcação",
   "Alambrado e equipamentos"
  ]
 },
 "lareira": {
  "rotulo": "Lareira",
  "tipo": "a_definir",
  "unidade": "un",
  "nota": "valor por lareira instalada",
  "fase": "adic",
  "servicos": [
   "Estrutura e chaminé",
   "Revestimento"
  ]
 },
 "playground": {
  "rotulo": "Playground",
  "tipo": "a_definir",
  "unidade": "m²",
  "nota": "valor por m² de área de playground",
  "fase": "adic",
  "servicos": [
   "Base e piso",
   "Equipamentos"
  ]
 },
 "deck": {
  "rotulo": "Deck",
  "tipo": "a_definir",
  "unidade": "m²",
  "nota": "valor por m² de deck",
  "fase": "adic",
  "servicos": [
   "Estrutura",
   "Piso do deck"
  ]
 }
}
$json$::jsonb AS novo) v
WHERE p.id = 'default';
