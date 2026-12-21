-- SPEC 174: registra 'obras_projeto' no catálogo de features (aba Projeto da obra).
-- Opt-in por empresa: chave ausente = desligada, porque o servidor de leitura ainda não existe.

CREATE OR REPLACE FUNCTION public._feature_catalog()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $function$
  SELECT ARRAY[
    'dashboard',
    'relatorios',
    'leads',
    'propostas',
    'clientes',
    'projetos',
    'planejamento',
    'timesheet',
    'mapa',
    'financeiro',
    'pessoas',
    'metas',
    'portal_cliente',
    'ai_hub',
    'capacidade',
    'templates',
    'ai_chat',
    'obras',
    'obras_fornecedores',
    'obras_clima',
    'obras_diario',
    'obras_cronograma',
    'obras_cotacoes',
    'obras_estoque',
    'obras_conta',
    'estimativa_obra',
    'obras_projeto'
  ];
$function$;
