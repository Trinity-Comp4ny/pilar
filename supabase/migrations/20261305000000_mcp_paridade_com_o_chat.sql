-- Paridade com o chat: projeto, fornecedor, categoria e centro de custo entram nos cadastros do conector.
-- Mesmo mecanismo e mesmas travas de 20261303000000; valor de contrato continua só na Pilar.
CREATE OR REPLACE FUNCTION seguranca.mcp_acao_modulo(p_dominio text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT CASE p_dominio WHEN 'clientes' THEN 'clientes' WHEN 'propostas' THEN 'propostas'
    WHEN 'disciplinas' THEN 'projetos' WHEN 'documentos' THEN 'projetos' WHEN 'obras' THEN 'obras'
    WHEN 'pessoas' THEN 'pessoas'
    WHEN 'novos_projetos' THEN 'projetos' WHEN 'apoio_financeiro' THEN 'financeiro' END;
$$;

CREATE OR REPLACE FUNCTION public.mcp_acao_def(p_acao text) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT d.def::jsonb FROM (VALUES
    ('cliente_criar', '{"dominio":"clientes","tabela":"clientes","op":"criar","obrigatorias":["nome"],"colunas":["nome","sobrenome","email","contato","tipo_pessoa","origem","endereco"]}'),
    ('cliente_editar', '{"dominio":"clientes","tabela":"clientes","op":"editar","colunas":["nome","sobrenome","email","contato","tipo_pessoa","origem","endereco"]}'),
    ('proposta_criar', '{"dominio":"propostas","tabela":"propostas","op":"criar","obrigatorias":["titulo","tipo"],"autor":"created_by","colunas":["titulo","tipo","cliente_id","lead_id","prazo_estimado_dias","validade","localizacao","area_m2","observacao"]}'),
    ('proposta_editar', '{"dominio":"propostas","tabela":"propostas","op":"editar","colunas":["titulo","prazo_estimado_dias","validade","localizacao","area_m2","observacao"]}'),
    ('proposta_retorno', '{"dominio":"propostas","tabela":"proposta_retornos","op":"criar","obrigatorias":["proposta_id","tipo","canal","texto"],"autor":"autor_id","colunas":["proposta_id","tipo","canal","texto"]}'),
    ('disciplina_criar', '{"dominio":"disciplinas","tabela":"projeto_disciplinas","op":"criar","obrigatorias":["projeto_id","nome"],"colunas":["projeto_id","nome","descricao","data_inicio","data_fim","prioridade","horas_estimadas"]}'),
    ('disciplina_editar', '{"dominio":"disciplinas","tabela":"projeto_disciplinas","op":"editar","colunas":["status","data_inicio","data_fim","prioridade","observacoes","justificativa_atraso"]}'),
    ('cotacao_criar', '{"dominio":"obras","tabela":"obra_cotacao","op":"criar","obrigatorias":["obra_id","descricao","tipo"],"autor":"created_by","colunas":["obra_id","descricao","tipo","quantidade","unidade","prazo_necessidade","observacoes"]}'),
    ('cotacao_editar', '{"dominio":"obras","tabela":"obra_cotacao","op":"editar","colunas":["descricao","quantidade","unidade","prazo_necessidade","observacoes"]}'),
    ('material_criar', '{"dominio":"obras","tabela":"obra_material","op":"criar","obrigatorias":["obra_id","nome","unidade"],"autor":"created_by","colunas":["obra_id","nome","unidade","categoria"]}'),
    ('material_movimento', '{"dominio":"obras","tabela":"obra_material_mov","op":"criar","obrigatorias":["obra_id","obra_material_id","tipo","quantidade","data"],"autor":"created_by","colunas":["obra_id","obra_material_id","tipo","quantidade","data","observacoes"]}'),
    ('diario_criar', '{"dominio":"obras","tabela":"obra_rdo","op":"criar","obrigatorias":["obra_id","data"],"autor":"created_by","colunas":["obra_id","data","clima","condicao_trabalho","efetivo","atividades","ocorrencias","pendencias"]}'),
    ('diario_editar', '{"dominio":"obras","tabela":"obra_rdo","op":"editar","colunas":["clima","condicao_trabalho","efetivo","atividades","ocorrencias","pendencias"]}'),
    ('impedimento_criar', '{"dominio":"obras","tabela":"obra_rdo_impedimento","op":"criar","obrigatorias":["rdo_id","tipo","descricao"],"autor":"created_by","colunas":["rdo_id","tipo","descricao"]}'),
    ('obra_editar', '{"dominio":"obras","tabela":"obras","op":"editar","colunas":["status","data_inicio_prevista","data_fim_prevista","observacoes"]}'),
    ('documento_criar', '{"dominio":"documentos","tabela":"documentos","op":"criar","obrigatorias":["projeto_id","codigo","titulo"],"colunas":["projeto_id","codigo","titulo","disciplina_id"]}'),
    ('documento_editar', '{"dominio":"documentos","tabela":"documentos","op":"editar","colunas":["codigo","titulo"]}'),
    ('pessoa_editar', '{"dominio":"pessoas","tabela":"pessoas","op":"editar","colunas":["cargo","telefone","horas_semanais"]}'),
    ('projeto_criar', '{"dominio":"novos_projetos","tabela":"projetos","op":"criar","obrigatorias":["nome"],"autor":"created_by","colunas":["nome","cliente_id","codigo_projeto","localizacao","prioridade","area_m2","data_inicio","data_previsao"]}'),
    ('fornecedor_criar', '{"dominio":"apoio_financeiro","tabela":"fornecedores","op":"criar","obrigatorias":["nome"],"colunas":["nome","cnpj","contato","email","telefone"]}'),
    ('categoria_criar', '{"dominio":"apoio_financeiro","tabela":"categorias_financeiras","op":"criar","obrigatorias":["nome","tipo"],"colunas":["nome","tipo"]}'),
    ('centro_custo_criar', '{"dominio":"apoio_financeiro","tabela":"centros_custo","op":"criar","obrigatorias":["nome"],"autor":"created_by","colunas":["nome","codigo","descricao"]}')
  ) AS d(acao, def) WHERE d.acao = p_acao;
$$;
