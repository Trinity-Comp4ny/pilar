-- SPEC 151: reserve o novo tipo de run ao backend, antes de registrar a tool MCP.
-- Políticas restritivas complementam (não substituem) as atuais de tenant e autor.
-- Sessões OAuth externas não leem o rascunho pelo PostgREST; a confirmação será
-- humana. Mesmo o autor perde a visibilidade ao perder acesso financeiro.
CREATE POLICY mcp_financeiro_runs_select ON public.agent_runs
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    agent_type <> 'mcp_lancamento_financeiro'
    OR (created_by = (SELECT auth.uid())
        AND (SELECT public.can_view_financeiro())
        AND NOT (SELECT seguranca.eh_app_externo()))
  );

-- Nenhum cliente direto pode fabricar, converter, editar ou apagar este tipo.
-- O service_role continua responsável pelo preparo; a futura RPC de aprovação
-- terá seu próprio bloqueio transacional e validação de sessão/permissão.
CREATE POLICY mcp_financeiro_runs_insert ON public.agent_runs
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (agent_type <> 'mcp_lancamento_financeiro');

CREATE POLICY mcp_financeiro_runs_update ON public.agent_runs
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (agent_type <> 'mcp_lancamento_financeiro')
  WITH CHECK (agent_type <> 'mcp_lancamento_financeiro');

CREATE POLICY mcp_financeiro_runs_delete ON public.agent_runs
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (agent_type <> 'mcp_lancamento_financeiro');

-- A trilha do novo tipo também não pode ser fabricada pelo autor do run.
CREATE POLICY mcp_financeiro_actions_insert ON public.agent_actions
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    NOT EXISTS (
      SELECT 1 FROM public.agent_runs r
      WHERE r.id = run_id AND r.agent_type = 'mcp_lancamento_financeiro'
    )
  );
