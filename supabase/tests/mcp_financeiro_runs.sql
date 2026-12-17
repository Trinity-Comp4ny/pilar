-- SPEC 151: o tipo reservado é privado, exige financeiro e não pode ser
-- fabricado/mudado diretamente. Outros runs mantêm seu comportamento.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(12);

SET LOCAL session_replication_role = 'replica';
INSERT INTO public.empresas (id, nome, owner_id, onboarding_completed, features) VALUES
  ('15100000-0000-4000-8000-000000000001', 'MCP A', NULL, TRUE, '{"financeiro":true}'),
  ('15100000-0000-4000-8000-000000000002', 'MCP B', NULL, TRUE, '{"financeiro":true}');
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role) VALUES
  ('15100000-0000-4000-8000-000000000011', 'mcp-a@example.invalid', '{}', 'authenticated', 'authenticated'),
  ('15100000-0000-4000-8000-000000000012', 'mcp-b@example.invalid', '{}', 'authenticated', 'authenticated'),
  ('15100000-0000-4000-8000-000000000013', 'mcp-c@example.invalid', '{}', 'authenticated', 'authenticated');
INSERT INTO public.profiles (id, empresa_id, first_name, last_name, email, role, onboarding_completed, financeiro_delegado) VALUES
  ('15100000-0000-4000-8000-000000000011', '15100000-0000-4000-8000-000000000001', 'MCP', 'A', 'mcp-a@example.invalid', 'user', TRUE, TRUE),
  ('15100000-0000-4000-8000-000000000012', '15100000-0000-4000-8000-000000000001', 'MCP', 'B', 'mcp-b@example.invalid', 'admin', TRUE, FALSE),
  ('15100000-0000-4000-8000-000000000013', '15100000-0000-4000-8000-000000000002', 'MCP', 'C', 'mcp-c@example.invalid', 'admin', TRUE, FALSE);
INSERT INTO public.agent_runs (id, empresa_id, created_by, agent_type, status, result) VALUES
  ('15100000-0000-4000-8000-000000000021', '15100000-0000-4000-8000-000000000001',
   '15100000-0000-4000-8000-000000000011', 'mcp_lancamento_financeiro', 'pending_review', '{"valor_centavos":1000}'),
  ('15100000-0000-4000-8000-000000000022', '15100000-0000-4000-8000-000000000001',
   '15100000-0000-4000-8000-000000000011', 'criar_lead', 'pending_review', '{}');
SET LOCAL session_replication_role = 'origin';

SELECT set_config('request.jwt.claims', '{"sub":"15100000-0000-4000-8000-000000000011","role":"authenticated","aal":"aal2"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000021'), 1, 'autor com financeiro vê');
SELECT throws_ok($$INSERT INTO public.agent_runs (empresa_id,created_by,agent_type) VALUES
  ('15100000-0000-4000-8000-000000000001','15100000-0000-4000-8000-000000000011','mcp_lancamento_financeiro')$$,
  '42501', NULL, 'não pode forjar novo run MCP');
SELECT throws_ok($$UPDATE public.agent_runs SET agent_type = 'mcp_lancamento_financeiro' WHERE id = '15100000-0000-4000-8000-000000000022'$$,
  '42501', NULL, 'não pode converter run comum em MCP');
UPDATE public.agent_runs SET status = 'approved' WHERE id = '15100000-0000-4000-8000-000000000021';
SELECT is((SELECT status::text FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000021'), 'pending_review', 'não pode aprovar por update direto');
DELETE FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000021';
SELECT is((SELECT count(*)::int FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000021'), 1, 'não pode apagar run reservado');
SELECT throws_ok($$INSERT INTO public.agent_actions (run_id, tool_name) VALUES ('15100000-0000-4000-8000-000000000021','forjado')$$,
  '42501', NULL, 'não pode forjar trilha do run MCP');
UPDATE public.agent_runs SET status = 'rejected' WHERE id = '15100000-0000-4000-8000-000000000022';
SELECT is((SELECT status::text FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000022'), 'rejected', 'run comum continua editável');

SELECT set_config('request.jwt.claims', '{"sub":"15100000-0000-4000-8000-000000000011","role":"authenticated","client_id":"15100000-0000-4000-8000-000000000099"}', true);
SELECT is((SELECT count(*)::int FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000021'), 0, 'token externo não lê run reservado');
SELECT set_config('request.jwt.claims', '{"sub":"15100000-0000-4000-8000-000000000012","role":"authenticated"}', true);
SELECT is((SELECT count(*)::int FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000021'), 0, 'outro admin da empresa não lê');
SELECT set_config('request.jwt.claims', '{"sub":"15100000-0000-4000-8000-000000000013","role":"authenticated"}', true);
SELECT is((SELECT count(*)::int FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000021'), 0, 'outra empresa não lê');

RESET ROLE;
SET LOCAL session_replication_role = 'replica';
UPDATE public.profiles SET financeiro_delegado = FALSE WHERE id = '15100000-0000-4000-8000-000000000011';
SET LOCAL session_replication_role = 'origin';
SELECT set_config('request.jwt.claims', '{"sub":"15100000-0000-4000-8000-000000000011","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000021'), 0, 'autor sem financeiro perde acesso');
SELECT is((SELECT count(*)::int FROM public.agent_runs WHERE id = '15100000-0000-4000-8000-000000000022'), 1, 'run comum continua visível');

SELECT * FROM finish();
ROLLBACK;
