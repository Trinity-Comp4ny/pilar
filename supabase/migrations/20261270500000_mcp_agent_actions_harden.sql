-- Deny direct audit-log inserts for any MCP privileged agent run.
-- Prior RLS policies used a subquery of agent_runs that could be filtered by
-- agent_runs' own RLS. This definer helper evaluates the run in its own tenant,
-- so a hidden protected run can never become an allowed row via NOT EXISTS.
CREATE FUNCTION seguranca.mcp_agent_action_insert_permitido(p_run_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
BEGIN
  IF v_empresa IS NULL OR auth.uid() IS NULL OR p_run_id IS NULL
    OR seguranca.eh_app_externo()
  THEN RETURN false; END IF;
  RETURN NOT EXISTS (
    SELECT 1 FROM public.agent_runs r
    WHERE r.id = p_run_id AND r.empresa_id = v_empresa
      AND r.agent_type IN ('mcp_lancamento_financeiro', 'mcp_projeto_status', 'mcp_tarefa_status')
  );
END;
$$;
REVOKE ALL ON FUNCTION seguranca.mcp_agent_action_insert_permitido(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION seguranca.mcp_agent_action_insert_permitido(uuid) TO authenticated;

CREATE POLICY mcp_agent_actions_definer_guard
  ON public.agent_actions AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (seguranca.mcp_agent_action_insert_permitido(run_id));
