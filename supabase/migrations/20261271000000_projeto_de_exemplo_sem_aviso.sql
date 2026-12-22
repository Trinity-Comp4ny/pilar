-- Projeto de exemplo não vira aviso nem pendência (SPEC 198).
--
-- O onboarding passa a preencher o "Projeto de exemplo" com disciplinas e prazos. Sem este filtro, semanas
-- depois o escritório receberia "Projeto de exemplo atrasado" no sino, no e-mail, na fila de pendências e no
-- resumo da semana.
--
-- Vale só enquanto ele se chama "Projeto de exemplo": quem renomeia está usando como projeto de verdade, e
-- projeto de verdade avisa. As funções são grandes e mudaram várias vezes: emenda só o trecho, como nas
-- migrations 20261120000000 e 20261260000000, e falha se ele não estiver como esperado. EXECUTE de
-- CREATE OR REPLACE mantém dono e grants.
DO $exemplo$
DECLARE
  c_de   constant text := 'p.deleted_at IS NULL';
  c_para constant text := $x$p.deleted_at IS NULL AND NOT (p.exemplo AND p.nome = 'Projeto de exemplo')$x$;
  c_proj_ativo constant text := $x$FROM public.projetos p
    WHERE p.deleted_at IS NULL$x$;
  v_def text;
BEGIN
  -- Nas duas, todo "p" com deleted_at é projeto.
  v_def := pg_get_functiondef('public.gerar_notificacoes_ambient()'::regprocedure);
  IF (length(v_def) - length(replace(v_def, c_de, ''))) / length(c_de) <> 6 THEN
    RAISE EXCEPTION 'SPEC 198: gerar_notificacoes_ambient mudou, confira os filtros de projeto';
  END IF;
  EXECUTE replace(v_def, c_de, c_para);

  v_def := pg_get_functiondef('public.get_resumo_semanal_fatos()'::regprocedure);
  IF (length(v_def) - length(replace(v_def, c_de, ''))) / length(c_de) <> 15 THEN
    RAISE EXCEPTION 'SPEC 198: get_resumo_semanal_fatos mudou, confira os filtros de projeto';
  END IF;
  EXECUTE replace(v_def, c_de, c_para);

  -- Aqui "p" também é proposta: só a lista de projetos ativos, de onde saem prazo e orçamento.
  v_def := pg_get_functiondef('public.agente_pendencias_detectar(uuid)'::regprocedure);
  IF (length(v_def) - length(replace(v_def, c_proj_ativo, ''))) / length(c_proj_ativo) <> 1 THEN
    RAISE EXCEPTION 'SPEC 198: agente_pendencias_detectar mudou, confira a lista de projetos ativos';
  END IF;
  EXECUTE replace(v_def, c_proj_ativo, replace(c_proj_ativo, c_de, c_para));
END;
$exemplo$;
