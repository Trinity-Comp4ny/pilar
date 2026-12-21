-- Registra 'projeto_arquivos' no catálogo de features (aba Arquivos do projeto, Google Drive).
-- Opt-in por empresa: chave ausente = desligada, até o envio de PDF estar pronto para todos.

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
    'obras_projeto',
    'projeto_arquivos'
  ];
$function$;
