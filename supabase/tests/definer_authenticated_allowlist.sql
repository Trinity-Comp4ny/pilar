-- pgTAP: lista nomeada das funções SECURITY DEFINER chamáveis por authenticated.
--
-- Contexto (2026-12-01, issues #1067 e #1068): o scripts/audit-security.mjs conta essas
-- funções nos bancos reais e trava o número na baseline, mas só roda no cron semanal.
-- O PR que criava uma RPC nova passava verde e o cron quebrava dias depois, o que
-- aconteceu oito vezes entre outubro e novembro. Este teste roda no CI de PR (job
-- database, supabase test db), contra o banco montado das migrations, e obriga o
-- próprio PR a declarar a função.
--
-- Criou uma RPC SECURITY DEFINER com EXECUTE para authenticated?
--   1. Confirme que ela confere quem chama (definer_exposta_sem_checagem.sql cobre o
--      mínimo por heurística).
--   2. Acrescente o nome na lista abaixo, em ordem alfabética.
--   3. Suba authenticated_chamavel em scripts/audit-security-baseline.json no mesmo PR,
--      com o motivo. O número lá conta sobrecargas (mesmo nome com argumentos
--      diferentes); a lista aqui é por nome.
-- Revogou ou apagou uma? Tire da lista e desça a baseline.
--
-- Funções de trigger ficam de fora (o Postgres não deixa chamá-las direto), igual ao script.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;

SELECT plan(2);

CREATE TEMP TABLE _declarada (nome text PRIMARY KEY);
INSERT INTO _declarada (nome)
SELECT unnest(ARRAY[
  'aceitar_convite_pendente', 'admin_create_company_owner', 'agente_pendencias_atualizar',
  'agente_servico_definir', 'agentes_historico', 'agentes_servicos', 'apontamento_de_origem',
  'apontamento_mover', 'apontamento_salvar', 'apontamentos_cobrar', 'aprovar_orcamento_agente',
  'ata_excluir', 'ata_item_decidir', 'ata_salvar', 'avisar_admin_capacidade', 'campo_aceitar_audio',
  'campo_convite_definir_senha', 'campo_criar_tarefa', 'campo_listar_antes_fechar',
  'campo_listar_contas_obra', 'campo_listar_fornecedores', 'campo_listar_rdos',
  'campo_listar_registros', 'campo_listar_tarefas', 'campo_registrar_efetivo',
  'campo_registrar_impedimento', 'campo_registrar_medicao', 'campo_registrar_tarefa_rdo',
  'campo_registrar_visita', 'campo_responder_efetivo', 'campo_revogar_acesso', 'campo_salvar_rdo',
  'campo_trocar_senha', 'campo_verify_session', 'can_manage_equipe', 'can_view_financeiro',
  'can_view_folha', 'cerebro_resumo', 'chamado_responder', 'check_convite_rate_limit',
  'cobranca_decidir', 'comunicados_para_mim', 'create_convite', 'create_portal_token',
  'create_projeto_completo', 'criar_aditivo_agente', 'criar_cartao_agente',
  'criar_categoria_agente', 'criar_centro_custo_agente', 'criar_cliente_agente',
  'criar_conta_agente', 'criar_despesa_agente', 'criar_disciplina_agente',
  'criar_fornecedor_agente', 'criar_lead_agente', 'criar_marco_agente', 'criar_pessoa_agente',
  'criar_projeto_agente', 'criar_proposta_agente', 'criar_receita_agente', 'current_effective_role',
  'current_impersonation', 'current_pessoa_id', 'disciplina_confirmacao_pedir',
  'disciplina_confirmar', 'disciplina_previsao_aplicar', 'disciplina_previsao_recusar', 'disciplinas_evidencias',
  'dispensar_comunicado', 'documento_excluir', 'documento_mostrar_cliente', 'documento_salvar',
  'documento_versao_adicionar', 'documento_versao_mover', 'eventos_agenda_colegas',
  'excluir_empresa_retencao', 'executar_acao_agente', 'extrato_buscar_lancamentos', 'extrato_conciliar',
  'extrato_conciliar_varios', 'extrato_desfazer',
  'extrato_fila', 'extrato_ignorar', 'extrato_importar', 'extrato_lancar', 'fases_do_projeto',
  'fechar_folha_agente', 'gerar_fatura', 'get_cliente_obra_detail', 'get_cliente_obra_orcamento',
  'get_cliente_obras', 'get_cliente_projeto_detail', 'get_cliente_projetos',
  'get_financial_chart_data', 'get_folha_pessoas_pii', 'get_folha_preview',
  'get_google_agenda_status', 'get_google_drive_status', 'get_projeto_rentabilidade_detalhe',
  'get_user_empresa_id', 'get_user_empresa_id_text', 'get_user_role', 'guard_login_attempt',
  'has_aal2', 'has_role', 'is_company_admin', 'is_feature_flag_enabled', 'is_impersonating',
  'is_ultra_admin', 'is_ultra_admin_scoped', 'limites_empresa', 'listar_agendas_colegas',
  'marcar_mensagens_portal_lidas_equipe', 'marcar_novidades_vistas',
  'mcp_financeiro_definir_permissao', 'mcp_financeiro_permissao', 'mcp_financeiro_revisar',
  'mcp_acao_definir_permissao', 'mcp_acao_desfazer', 'mcp_acao_permissao',
  'mcp_consulta_bloqueios', 'mcp_consulta_bloquear',
  'mcp_lead_desfazer', 'mcp_leads_definir_permissao', 'mcp_leads_permissao',
  'mcp_operacao_revisar',
  'mcp_projetos_definir_permissao', 'mcp_projetos_permissao', 'mcp_projetos_preparar_chat',
  'mcp_projetos_revisar', 'mcp_projetos_desfazer',
  'mcp_tarefa_edicao_desfazer',
    'mcp_tarefas_definir_permissao',
    'mcp_tarefas_desfazer', 'mcp_tarefas_permissao',
  'mcp_tarefas_revisar', 'mfa_backup_codes_remaining', 'mfa_consume_backup_code',
  'mfa_generate_backup_codes', 'my_empresa_id', 'novidades_publicadas', 'obra_passaporte_enviar',
  'obra_passaporte_retirar', 'obra_passaporte_situacao', 'obra_relatorio_salvar',
  'ops_decidir_acao', 'ops_definir_agente_ativo', 'ops_marcar_empresa_interna', 'ops_produto',
  'ops_receita', 'ops_saude_empresas', 'pagar_fatura', 'pedir_acesso',
  'pilar_set_ultra_admin_scope', 'pode_acessar_lancamento_anexo', 'pode_acessar_proposta_pdf',
  'portal_aprovar_entrega', 'portal_change_password', 'portal_contar_mensagens_nao_lidas',
  'portal_convite_consultar', 'portal_convite_definir_senha', 'portal_enviar_mensagem', 'portal_financeiro',
  'portal_get_projeto_disciplinas', 'portal_get_projeto_full', 'portal_iniciar_previa',
  'portal_listar_aditivos', 'portal_listar_atualizacoes', 'portal_listar_documentos',
  'portal_listar_entregas', 'portal_listar_mensagens', 'portal_listar_relatorios_obra',
  'portal_listar_solicitacoes', 'portal_marcar_mensagens_lidas', 'portal_passaporte_obra', 'portal_passaporte_visto',
  'portal_responder_aditivo', 'portal_sessao_leitura', 'portal_solicitar_revisao_entrega',
  'portal_verify_session', 'portal_verify_session_readonly', 'projeto_aditivo_prazo_criar',
  'projeto_atualizacao_retirar', 'projeto_atualizacao_salvar', 'projeto_monitoramento_configurar',
  'projeto_monitoramento_status', 'projeto_prazo_avisar', 'prospec_config_salvar',
  'prospec_followups', 'prospec_montar_fila', 'prospec_registrar', 'prospec_resultados',
  'publicar_link_proposta', 'publicar_release', 'registrar_acesso_ultra_admin',
  'registrar_dispositivo', 'request_data_deletion', 'request_data_export',
  'resolver_solicitacao_tokens', 'revogar_link_proposta', 'rpc_apagar_notificacoes_comentario',
  'rpc_avaliar_fornecedor', 'rpc_calcular_wip', 'rpc_concluir_marco_cobranca',
  'rpc_concluir_revisao', 'rpc_confirmar_cobranca_aditivo', 'rpc_converter_lead_cliente',
  'rpc_converter_proposta_projeto', 'rpc_criar_aditivo_projeto', 'rpc_criar_convite_cotacao',
  'rpc_criar_transferencia', 'rpc_custo_real_projeto', 'rpc_daily_maintenance',
  'rpc_dashboard_rentabilidade', 'rpc_definir_causa_revisao', 'rpc_editar_transferencia',
  'rpc_decidir_pagamento_informado', 'rpc_enviar_aditivo_cliente', 'rpc_excluir_projeto',
  'rpc_excluir_transferencia',
  'rpc_faturar_marco', 'rpc_fornecedor_entregas', 'rpc_gerar_alertas', 'rpc_gerar_despesas_recorrentes',
  'rpc_gerar_parcelas_dia_fixo', 'rpc_gerar_parcelas_projeto', 'rpc_grupo_parcela_criar',
  'rpc_grupo_parcela_editar_em_aberto', 'rpc_grupo_parcela_quitar_antecipado',
  'rpc_grupo_parcela_renegociar', 'rpc_lancamento_set_rateio', 'rpc_meta_historico',
  'rpc_metas_progresso', 'rpc_notificar_mencao', 'rpc_notificar_proxima_etapa',
  'rpc_obra_despesa_excluir', 'rpc_obra_despesa_salvar', 'rpc_obra_medicao_aprovar', 'rpc_obra_solicitacao_compra',
  'rpc_pausar_disciplina', 'rpc_pausar_projeto', 'rpc_perfil_publico',
  'rpc_prever_cobranca_aditivo', 'rpc_projeto_rentabilidade', 'rpc_registrar_atividade_projeto',
  'rpc_registrar_revisao', 'rpc_reordenar_projetos', 'rpc_restaurar', 'rpc_restaurar_projeto',
  'rpc_resumo_aditivos_projeto', 'rpc_retomar_disciplina', 'rpc_retomar_projeto',
  'rpc_revogar_convite_cotacao', 'rpc_salvar_marcos_cobranca', 'rpc_soft_delete',
  'rpc_soft_delete_grupo', 'rpc_sync_metas', 'set_access_profile', 'set_equipe_delegado',
  'set_financeiro_delegado', 'set_google_agenda_calendario_visivel',
  'set_google_agenda_compartilhamento', 'set_google_agenda_lembrete', 'set_metas_delegado',
  'set_modulos_ocultos', 'set_onboarding_state', 'set_painel_layout', 'solicitar_mais_tokens',
  'start_impersonation', 'stop_impersonation', 'sync_disciplina_responsaveis',
  'ultra_admin_definir_nivel_override', 'ultra_admin_estender_trial',
  'ultra_admin_listar_pedidos_exclusao', 'ultra_admin_listar_retencao', 'ultra_admin_listar_trials',
  'ultra_admin_marcar_preservar_dados', 'update_company_features', 'update_projeto_completo',
  'update_user_access', 'user_has_feature', 'vincular_pessoa_conta'
]);

CREATE TEMP TABLE _exposta AS
SELECT DISTINCT p.proname::text AS nome
  FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace
   AND p.prosecdef
   AND p.prorettype <> 'trigger'::regtype
   AND has_function_privilege('authenticated', p.oid, 'EXECUTE');

-- 1. Nenhuma função chamável por authenticated fica fora da lista.
SELECT is(
  (SELECT COALESCE(array_agg(e.nome ORDER BY e.nome), '{}'::text[])
     FROM _exposta e
    WHERE e.nome NOT IN (SELECT nome FROM _declarada)),
  '{}'::text[],
  'toda SECURITY DEFINER chamável por authenticated está declarada (e a baseline subiu no mesmo PR)'
);

-- 2. A lista não apodrece: o que foi revogado ou apagado sai dela (e a baseline desce).
SELECT is(
  (SELECT COALESCE(array_agg(d.nome ORDER BY d.nome), '{}'::text[])
     FROM _declarada d
    WHERE d.nome NOT IN (SELECT nome FROM _exposta)),
  '{}'::text[],
  'toda função da lista ainda existe e ainda é chamável por authenticated'
);

SELECT * FROM finish();

ROLLBACK;
