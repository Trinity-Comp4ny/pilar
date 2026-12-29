-- pgTAP: cadastros que o conector ganhou para acompanhar o chat.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(4);

SELECT is(
  (SELECT array_agg(seguranca.mcp_acao_modulo(public.mcp_acao_def(a)->>'dominio') ORDER BY n)
     FROM unnest(ARRAY['projeto_criar','fornecedor_criar','categoria_criar','centro_custo_criar']) WITH ORDINALITY AS t(a,n)),
  ARRAY['projetos','financeiro','financeiro','financeiro'], 'cada ação nova exige o módulo certo');
SELECT ok(NOT (public.mcp_acao_def('projeto_criar')->'colunas') ? 'valor_contrato', 'valor de contrato fica na Pilar');
SELECT is(
  (SELECT count(*)::int FROM unnest(ARRAY['projeto_criar','fornecedor_criar','categoria_criar','centro_custo_criar']) a,
     jsonb_array_elements_text(public.mcp_acao_def(a)->'colunas') c
   WHERE NOT seguranca.tem_coluna(public.mcp_acao_def(a)->>'tabela', c)), 0, 'toda coluna existe na tabela');
SELECT is(public.mcp_acao_def('cliente_criar')->>'dominio', 'clientes', 'o que já existia continua');

SELECT * FROM finish();
ROLLBACK;
